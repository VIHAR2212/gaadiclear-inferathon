export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
  durationMs: number;
  createdAt: number;
}

export interface ToastInput {
  tone: ToastTone;
  title: string;
  description?: string;
  durationMs?: number;
}

export const MAX_VISIBLE_TOASTS = 4;

export function defaultToastDurationMs(tone: ToastTone): number {
  if (tone === "error" || tone === "warning") return 6000;
  return 4200;
}

export function enqueueToast(
  current: readonly ToastMessage[],
  input: ToastInput,
  id: string,
  now = Date.now()
): ToastMessage[] {
  const title = input.title.trim();
  const description = input.description?.trim() || undefined;
  if (!title) return [...current];

  // Deduplicate identical consecutive toast messages so rapid retries stay calm
  const filtered = current.filter(
    (item) => !(item.tone === input.tone && item.title === title && item.description === description)
  );

  const nextToast: ToastMessage = {
    id,
    tone: input.tone,
    title,
    description,
    durationMs:
      typeof input.durationMs === "number" && input.durationMs > 0
        ? input.durationMs
        : defaultToastDurationMs(input.tone),
    createdAt: now,
  };

  return [...filtered, nextToast].slice(-MAX_VISIBLE_TOASTS);
}

export function removeToast(current: readonly ToastMessage[], id: string): ToastMessage[] {
  return current.filter((item) => item.id !== id);
}
