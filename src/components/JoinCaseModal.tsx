"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, Loader2, ShieldCheck, Upload, UserCheck, X } from "lucide-react";
import {
  isValidShareCode,
  JoinRole,
  normalizeShareCode,
} from "@/lib/cases/custom-cases";

interface JoinCaseModalProps {
  open: boolean;
  onClose: () => void;
  onJoin: (shareCode: string, role: JoinRole) => Promise<{ ok: boolean; error?: string }>;
}

export function JoinCaseModal({ open, onClose, onJoin }: JoinCaseModalProps) {
  const [shareCode, setShareCode] = useState("");
  const [role, setRole] = useState<JoinRole>("buyer");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const normalized = normalizeShareCode(shareCode);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidShareCode(normalized)) {
      setError("Enter a valid 10-character Deal Share Code (e.g. GC8492X7A9).");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const result = await onJoin(normalized, role);
      if (!result.ok) {
        setError(result.error || "Could not join that deal. Check the 10-character code.");
        return;
      }
      setShareCode("");
      onClose();
    } catch {
      setError("Network error while joining deal. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-case-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border-strong)] shadow-2xl p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4 pb-3.5 mb-4 border-b border-[var(--border)]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.06em] text-[var(--accent)]">
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>10-Char Deal Access</span>
            </div>
            <h2
              id="join-case-modal-title"
              className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)] mt-0.5"
            >
              Join Shared Deal Room
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close join modal"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="join-share-code"
              className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1.5"
            >
              10-Character Share Code
            </label>
            <input
              id="join-share-code"
              type="text"
              value={shareCode}
              onChange={(e) => setShareCode(normalizeShareCode(e.target.value))}
              placeholder="GC8492X7A9"
              maxLength={10}
              autoComplete="off"
              spellCheck={false}
              required
              className="w-full h-11 px-3.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] font-mono text-[16px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] placeholder:tracking-[0.08em] focus:outline-none focus:border-[var(--accent)] transition-colors"
            />
            <p className="mt-1 text-[11.5px] text-[var(--ink-muted)]">
              Ask the Broker or Buyer for their 10-character GaadiClear share code.
            </p>
          </div>

          <div>
            <span className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1.5">
              Select Your Role
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRole("buyer")}
                aria-pressed={role === "buyer"}
                className={`p-3 rounded-xl border text-left transition-all ${
                  role === "buyer"
                    ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink-primary)]"
                    : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-primary)]">
                  <UserCheck className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                  <span>I am the Buyer</span>
                </div>
                <p className="text-[11px] text-[var(--ink-muted)] mt-1 leading-snug">
                  Verify checks, lock escrow &amp; approve payout
                </p>
              </button>

              <button
                type="button"
                onClick={() => setRole("seller")}
                aria-pressed={role === "seller"}
                className={`p-3 rounded-xl border text-left transition-all ${
                  role === "seller"
                    ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink-primary)]"
                    : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-primary)]">
                  <Upload className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                  <span>I am the Seller</span>
                </div>
                <p className="text-[11px] text-[var(--ink-muted)] mt-1 leading-snug">
                  View checks &amp; upload RC / Form 35 NOC proofs
                </p>
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg bg-[var(--danger-bg)] border border-[var(--danger-ink)]/30 px-3 py-2 text-[12px] font-medium text-[var(--danger-ink)]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || normalized.length < 10}
              className="h-10 px-4 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 transition-all"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Join Deal Room</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
