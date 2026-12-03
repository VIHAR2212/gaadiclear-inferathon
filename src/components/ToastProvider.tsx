"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertTriangle, Check, Info, X } from "lucide-react";
import {
  enqueueToast,
  removeToast,
  ToastInput,
  ToastMessage,
  ToastTone,
} from "@/lib/ui/toast-store";

interface ToastContextValue {
  notify: (input: ToastInput) => string;
  success: (title: string, description?: string, durationMs?: number) => string;
  error: (title: string, description?: string, durationMs?: number) => string;
  warning: (title: string, description?: string, durationMs?: number) => string;
  info: (title: string, description?: string, durationMs?: number) => string;
  dismiss: (id: string) => void;
  clearAll: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

function ToastToneIcon({ tone }: { tone: ToastTone }) {
  switch (tone) {
    case "success":
      return <Check className="w-4 h-4 text-[var(--ok-ink)] shrink-0 mt-0.5" strokeWidth={2.25} aria-hidden="true" />;
    case "error":
      return <X className="w-4 h-4 text-[var(--danger-ink)] shrink-0 mt-0.5" strokeWidth={2.25} aria-hidden="true" />;
    case "warning":
      return <AlertTriangle className="w-4 h-4 text-[var(--warn-ink)] shrink-0 mt-0.5" aria-hidden="true" />;
    default:
      return <Info className="w-4 h-4 text-[var(--ink-primary)] shrink-0 mt-0.5" aria-hidden="true" />;
  }
}

interface ToastCardProps {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}

function ToastCard({ toast, onDismiss }: ToastCardProps) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, toast.durationMs);
    return () => window.clearTimeout(timer);
  }, [onDismiss, paused, toast.durationMs, toast.id]);

  const role = toast.tone === "error" || toast.tone === "warning" ? "alert" : "status";
  const labelColor =
    toast.tone === "error"
      ? "text-[var(--danger-ink)]"
      : toast.tone === "warning"
      ? "text-[var(--warn-ink)]"
      : "text-[var(--ink-primary)]";

  return (
    <div
      role={role}
      data-toast-tone={toast.tone}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3.5 py-3 flex items-start gap-2.5 toast-enter"
    >
      <ToastToneIcon tone={toast.tone} />
      <div className="flex-1 min-w-0">
        <div className={`text-[13px] font-semibold leading-snug ${labelColor}`}>
          {toast.title}
        </div>
        {toast.description && (
          <p className="text-[12px] text-[var(--ink-secondary)] mt-0.5 leading-relaxed break-words">
            {toast.description}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="shrink-0 -mr-1 -mt-1 inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--ink-muted)] gc-hover-ink gc-hover-surface transition-colors"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const seqRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => removeToast(prev, id));
  }, []);

  const clearAll = useCallback(() => {
    setToasts([]);
  }, []);

  const notify = useCallback((input: ToastInput) => {
    seqRef.current += 1;
    const id = `toast-${Date.now().toString(36)}-${seqRef.current}`;
    setToasts((prev) => enqueueToast(prev, input, id));
    return id;
  }, []);

  const success = useCallback(
    (title: string, description?: string, durationMs?: number) =>
      notify({ tone: "success", title, description, durationMs }),
    [notify]
  );

  const error = useCallback(
    (title: string, description?: string, durationMs?: number) =>
      notify({ tone: "error", title, description, durationMs }),
    [notify]
  );

  const warning = useCallback(
    (title: string, description?: string, durationMs?: number) =>
      notify({ tone: "warning", title, description, durationMs }),
    [notify]
  );

  const info = useCallback(
    (title: string, description?: string, durationMs?: number) =>
      notify({ tone: "info", title, description, durationMs }),
    [notify]
  );

  const value = useMemo<ToastContextValue>(
    () => ({ notify, success, error, warning, info, dismiss, clearAll }),
    [clearAll, dismiss, error, info, notify, success, warning]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        className="pointer-events-none fixed z-50 bottom-[72px] inset-x-3 sm:left-auto sm:bottom-5 sm:right-5 sm:w-[380px] flex flex-col gap-2"
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
