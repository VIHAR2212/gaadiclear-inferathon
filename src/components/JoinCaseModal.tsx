"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, Lock, ShieldCheck, UserCheck, X } from "lucide-react";
import {
  isValidShareCode,
  JoinRole,
  normalizeShareCode,
} from "@/lib/cases/custom-cases";

interface JoinCaseModalProps {
  open: boolean;
  isAuthenticated?: boolean;
  loggedInDisplayName?: string;
  onRequireSignIn?: () => void;
  onClose: () => void;
  onJoin: (shareCode: string, role: JoinRole) => Promise<{ ok: boolean; error?: string }>;
}

const JOIN_ROLE_CAPTIONS: Record<JoinRole, string> = {
  broker:
    "Broker Portal · Monitor RTO checks, manage Seller edit permissions, and coordinate escrow.",
  buyer:
    "Buyer Portal · Review verified RTO checks, lock escrow funds, and release or refund.",
  seller:
    "Seller Portal · Upload RC, Form 35 NOC, Insurance & PUC papers and track payout.",
};

export function JoinCaseModal({
  open,
  isAuthenticated = true,
  loggedInDisplayName = "",
  onRequireSignIn,
  onClose,
  onJoin,
}: JoinCaseModalProps) {
  const [shareCode, setShareCode] = useState("");
  const [role, setRole] = useState<JoinRole>("buyer");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setShareCode("");
    setRole("buyer");
    setError(null);
    setSubmitting(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const cleaned = normalizeShareCode(shareCode);
  const validCode = isValidShareCode(cleaned);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    if (!validCode) {
      setError("Enter the exact 10-character Deal Share Code (letters & numbers).");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await onJoin(cleaned, role);
      if (result.ok) {
        onClose();
      } else {
        setError(result.error || "Deal Share Code not found.");
      }
    } catch {
      setError("Could not verify this Deal Share Code right now.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-case-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-[440px] rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#141414] border border-[var(--border-strong)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center shrink-0">
              {isAuthenticated ? (
                <KeyRound className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              ) : (
                <Lock className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h2
                id="join-case-modal-title"
                className="text-[15.5px] font-semibold text-[var(--ink-primary)] leading-snug"
              >
                Join Shared Deal Room
              </h2>
              <p className="text-[12px] text-[var(--ink-muted)] mt-0.5">
                {isAuthenticated
                  ? "Enter the 10-character Deal Share Code from your broker or counterparty."
                  : "Sign in to verify your identity before joining a deal room."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close join deal dialog"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {!isAuthenticated ? (
          <div
            data-testid="join-signin-required-gate"
            className="px-5 py-6 space-y-4 text-center"
          >
            <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-[14px] font-semibold text-[var(--ink-primary)]">
                Sign-In Required to Join a Deal
              </p>
              <p className="text-[12.5px] text-[var(--ink-secondary)] leading-relaxed">
                For RTO &amp; Escrow audit security, every Broker, Buyer, and Seller joining a deal
                room must be signed in before accessing documents or receipts.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[13px] font-medium text-[var(--ink-primary)] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="join-modal-signin-btn"
                onClick={() => onRequireSignIn?.()}
                className="h-10 px-4 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[13px] font-semibold transition-colors"
              >
                Sign In to Join Deal
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="px-5 py-4 space-y-4">
            {loggedInDisplayName && (
              <div
                data-testid="join-modal-signed-in-pill"
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12px]"
              >
                <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] min-w-0">
                  <UserCheck className="w-3.5 h-3.5 text-[#10b981] shrink-0" aria-hidden="true" />
                  <span className="shrink-0">Signed in as:</span>
                  <strong className="font-semibold text-[var(--ink-primary)] truncate">
                    {loggedInDisplayName}
                  </strong>
                </span>
                <span className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[var(--ink-muted)] shrink-0">
                  Verified
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="join-share-code"
                className="block text-[12px] font-medium text-[var(--ink-secondary)]"
              >
                10-Character Share Code
              </label>
              <input
                id="join-share-code"
                type="text"
                value={shareCode}
                onChange={(e) => {
                  setShareCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10));
                  setError(null);
                }}
                placeholder="GC7X9K2M4P"
                maxLength={10}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                className="w-full h-11 px-3.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-strong)] font-mono text-[16px] font-bold tracking-[0.16em] uppercase text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] placeholder:tracking-[0.08em] focus:outline-none focus:border-[var(--accent)]"
              />
              <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                <span>Alphanumeric · Case-insensitive</span>
                <span className="font-mono tabular-nums">{cleaned.length}/10</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                Join this Deal As
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  aria-pressed={role === "broker"}
                  data-testid="join-role-broker-btn"
                  onClick={() => setRole("broker")}
                  className={`h-10 rounded-lg border text-[13px] font-medium transition-colors ${
                    role === "broker"
                      ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink-primary)]"
                      : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Broker
                </button>
                <button
                  type="button"
                  aria-pressed={role === "buyer"}
                  data-testid="join-role-buyer-btn"
                  onClick={() => setRole("buyer")}
                  className={`h-10 rounded-lg border text-[13px] font-medium transition-colors ${
                    role === "buyer"
                      ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink-primary)]"
                      : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Buyer
                </button>
                <button
                  type="button"
                  aria-pressed={role === "seller"}
                  data-testid="join-role-seller-btn"
                  onClick={() => setRole("seller")}
                  className={`h-10 rounded-lg border text-[13px] font-medium transition-colors ${
                    role === "seller"
                      ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink-primary)]"
                      : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Seller
                </button>
              </div>
              <p
                data-testid="join-role-caption"
                className="text-[11.5px] text-[var(--ink-muted)] flex items-start gap-1.5 pt-0.5 leading-snug"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--ok-ink)] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{JOIN_ROLE_CAPTIONS[role]}</span>
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg bg-[var(--danger-bg)] border border-[var(--danger-ink)]/25 px-3 py-2 text-[12.5px] font-medium text-[var(--danger-ink)]"
              >
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="h-9 px-3.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[13px] font-medium text-[var(--ink-primary)] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !validCode}
                className="h-9 px-4 rounded-lg bg-[#C84B11] hover:bg-[#D95516] disabled:opacity-45 text-white text-[13px] font-semibold transition-colors"
              >
                {submitting ? "Verifying Code..." : "Join Deal Room"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
