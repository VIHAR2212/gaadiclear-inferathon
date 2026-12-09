/**
 * Whisper-quiet, calm Google-Keynote-style ambient background soundscape
 * synthesized purely via the browser Web Audio API (zero external audio files).
 *
 * Acoustic design:
 * - Warm detuned sine + triangle harmonic pad chords (Cmaj9 -> Am9 -> Fmaj9 -> G6sus4)
 * - Gentle low-pass filter (~320Hz) with slow organic LFO breathing (0.08Hz)
 * - Ultra-low default volume (~0.09 master gain, ~ -22dB) so a human voiceover
 *   recorded or layered afterward sits cleanly on top with zero masking
 * - Smooth 1.5-second fade-in on play/unmute and 1.5-second fade-out on pause/mute/end
 */

export const AMBIENT_DEFAULT_GAIN = 0.09; // ~9-10% (~ -22dB)
export const AMBIENT_LOWPASS_HZ = 320;
export const AMBIENT_FADE_SECONDS = 1.5;

/** Warm minimalist 4-chord progression (Hz) in low-mid register that never clashes with vocal formants. */
export const AMBIENT_CHORD_PROGRESSION_HZ: readonly (readonly number[])[] = [
  // Cmaj9 (C3, G3, B3, D4)
  [130.81, 196.0, 246.94, 293.66],
  // Am9 (A2, E3, B3, C4)
  [110.0, 164.81, 246.94, 261.63],
  // Fmaj9 (F2, C3, G3, A3)
  [87.31, 130.81, 196.0, 220.0],
  // G6sus4 (G2, D3, A3, C4)
  [98.0, 146.83, 220.0, 261.63],
] as const;

interface PadVoice {
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  gain: GainNode;
}

export class CalmAmbientSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoDepth: GainNode | null = null;
  private voices: PadVoice[] = [];
  private chordTimer: ReturnType<typeof setInterval> | null = null;
  private chordIndex = 0;
  private active = false;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(AMBIENT_LOWPASS_HZ, ctx.currentTime);
      filter.Q.setValueAtTime(0.65, ctx.currentTime);

      // Slow organic breathing LFO modulating filter cutoff gently (+/- 55Hz)
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.08, ctx.currentTime);
      lfoDepth.gain.setValueAtTime(55, ctx.currentTime);
      lfo.connect(lfoDepth);
      lfoDepth.connect(filter.frequency);
      lfo.start();

      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      const initialChord = AMBIENT_CHORD_PROGRESSION_HZ[0];
      const voices: PadVoice[] = initialChord.map((freq, idx) => {
        const voiceGain = ctx.createGain();
        // Slightly attenuate upper chord notes for velvet warmth
        voiceGain.gain.setValueAtTime(idx === 0 ? 0.34 : 0.22, ctx.currentTime);

        const oscA = ctx.createOscillator();
        oscA.type = "sine";
        oscA.frequency.setValueAtTime(freq, ctx.currentTime);
        oscA.detune.setValueAtTime(-4, ctx.currentTime);

        const oscB = ctx.createOscillator();
        oscB.type = "triangle";
        oscB.frequency.setValueAtTime(freq, ctx.currentTime);
        oscB.detune.setValueAtTime(4.5, ctx.currentTime);

        oscA.connect(voiceGain);
        oscB.connect(voiceGain);
        voiceGain.connect(filter);

        oscA.start();
        oscB.start();

        return { oscA, oscB, gain: voiceGain };
      });

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.filter = filter;
      this.lfo = lfo;
      this.lfoDepth = lfoDepth;
      this.voices = voices;

      // Gently glide to the next warm harmonic chord every 14 seconds
      this.chordTimer = setInterval(() => {
        this.advanceChord();
      }, 14_000);

      return ctx;
    } catch {
      return null;
    }
  }

  private advanceChord(): void {
    if (!this.ctx || this.voices.length === 0) return;
    this.chordIndex = (this.chordIndex + 1) % AMBIENT_CHORD_PROGRESSION_HZ.length;
    const targetChord = AMBIENT_CHORD_PROGRESSION_HZ[this.chordIndex];
    const now = this.ctx.currentTime;
    const glideEnd = now + 3.2;

    this.voices.forEach((voice, idx) => {
      const targetFreq = targetChord[idx] ?? targetChord[0];
      try {
        voice.oscA.frequency.cancelScheduledValues(now);
        voice.oscA.frequency.setValueAtTime(voice.oscA.frequency.value, now);
        voice.oscA.frequency.linearRampToValueAtTime(targetFreq, glideEnd);

        voice.oscB.frequency.cancelScheduledValues(now);
        voice.oscB.frequency.setValueAtTime(voice.oscB.frequency.value, now);
        voice.oscB.frequency.linearRampToValueAtTime(targetFreq, glideEnd);
      } catch {
        // Ignore scheduling race during teardown
      }
    });
  }

  private rampGainTo(targetGain: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(
        Math.max(0.0001, this.masterGain.gain.value),
        now
      );
      this.masterGain.gain.linearRampToValueAtTime(
        Math.max(0.0001, targetGain),
        now + AMBIENT_FADE_SECONDS
      );
    } catch {
      // Ignore if AudioContext is closed
    }
  }

  /**
   * Starts or resumes the whisper-quiet ambient pad with a 1.5s fade-in.
   */
  public async start(): Promise<boolean> {
    this.active = true;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      this.rampGainTo(this.muted ? 0.0001 : AMBIENT_DEFAULT_GAIN);
      return ctx.state === "running";
    } catch {
      return false;
    }
  }

  /**
   * Smoothly fades out the ambient pad over 1.5s (on Pause or commercial end).
   */
  public pause(): void {
    this.active = false;
    this.rampGainTo(0.0001);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx) {
      if (!muted && this.active) {
        void this.start();
      }
      return;
    }
    if (muted) {
      this.rampGainTo(0.0001);
    } else if (this.active) {
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().then(() => {
          this.rampGainTo(AMBIENT_DEFAULT_GAIN);
        });
      } else {
        this.rampGainTo(AMBIENT_DEFAULT_GAIN);
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public dispose(): void {
    this.active = false;
    if (this.chordTimer) {
      clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    for (const voice of this.voices) {
      try {
        voice.oscA.stop();
        voice.oscB.stop();
        voice.oscA.disconnect();
        voice.oscB.disconnect();
        voice.gain.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.voices = [];
    try {
      this.lfo?.stop();
      this.lfo?.disconnect();
      this.lfoDepth?.disconnect();
      this.filter?.disconnect();
      this.masterGain?.disconnect();
      if (this.ctx && this.ctx.state !== "closed") {
        void this.ctx.close();
      }
    } catch {
      // Ignore teardown errors
    }
    this.lfo = null;
    this.lfoDepth = null;
    this.filter = null;
    this.masterGain = null;
    this.ctx = null;
  }
}
