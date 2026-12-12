"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Lock, Mail, UserCheck, Users } from "lucide-react";
import type { DealPartyReadiness } from "@/lib/rules/deal-guardrails";
import { useToast } from "@/components/ToastProvider";

export interface WaitingForPartiesCardProps {
  readiness: DealPartyReadiness;
  shareCode?: string | null;
  canAssignEmail?: boolean;
  assigning?: boolean;
  onAssignEmail?: (role: "buyer" | "seller", email: string) => Promise<boolean> | boolean | void;
  variant?: "header" | "tab";
  tabLabel?: string;
}

export const WaitingForPartiesCard = React.memo(function WaitingForPartiesCard({
  readiness,
  shareCode,
  canAssignEmail = false,
  assigning = false,
  onAssignEmail,
  variant = "header",
  tabLabel,
}: WaitingForPartiesCardProps) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const defaultRole: "buyer" | "seller" = !readiness.hasSeller ? "seller" : "buyer";
  const [targetRole, setTargetRole] = useState<"buyer" | "seller">(defaultRole);
  const [emailInput, setEmailInput] = useState("");

  useEffect(() => {
    if (readiness.missingParties.length === 1) {
      setTargetRole(readiness.missingParties[0]);
    }
  }, [readiness.missingParties]);

  if (readiness.hasBothParties) return null;

  const cleanCode = (shareCode || "").trim().toUpperCase();
  const bothMissing = readiness.missingParties.length === 2;

  const handleCopyCode = async () => {
    if (!cleanCode) return;
    try {
      await navigator.clipboard.writeText(cleanCode);
      setCopied(true);
      toast.success("Share Code copied", `Send ${cleanCode} so the missing party can join.`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Copy failed", "Please select and copy the 10-character Share Code manually.");
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = emailInput.trim().toLowerCase();
    if (!cleaned || !onAssignEmail) return;
    const ok = await onAssignEmail(targetRole, cleaned);
    if (ok !== false) {
      setEmailInput("");
    }
  };

  const isHeader = variant === "header";

  return (
    <section
      role="status"
      aria-live="polite"
      data-testid={isHeader ? "waiting-for-parties-header" : "waiting-for-parties-tab"}
      className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-amber-500/45 overflow-hidden shadow-xs"
    >
      {/* Top Status Strip */}
      <div className="px-4 py-3 bg-amber-500/10 border-b border-amber-500/25 flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-700 [html[data-ax-mode='dark']_&]:text-amber-300 inline-flex items-center justify-center shrink-0 mt-0.5">
            <Users className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <h2 className="text-[13.5px] font-semibold text-[var(--ink-primary)] leading-snug">
              Waiting for Buyer &amp; Seller to Join Before Case Starts
            </h2>
            <p className="text-[12px] text-[var(--ink-secondary)] leading-snug">
              {tabLabel
                ? `${tabLabel} actions are locked until both Buyer and Seller are in this Deal Room.`
                : "Document uploads, verification checks, Escrow funding, and direct payments unlock automatically as soon as both parties are present."}
            </p>
          </div>
        </div>

        {/* Party Presence Badges */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span
            data-testid="party-status-seller"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-semibold border ${
              readiness.hasSeller
                ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300"
                : "bg-amber-500/15 border-amber-500/40 text-amber-800 [html[data-ax-mode='dark']_&]:text-amber-300"
            }`}
          >
            {readiness.hasSeller ? (
              <UserCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <span>{readiness.hasSeller ? "Seller: Joined" : "Seller: Pending"}</span>
          </span>

          <span
            data-testid="party-status-buyer"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-semibold border ${
              readiness.hasBuyer
                ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300"
                : "bg-amber-500/15 border-amber-500/40 text-amber-800 [html[data-ax-mode='dark']_&]:text-amber-300"
            }`}
          >
            {readiness.hasBuyer ? (
              <UserCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <span>{readiness.hasBuyer ? "Buyer: Joined" : "Buyer: Pending"}</span>
          </span>
        </div>
      </div>

      {/* Share Code + Quick Assign Active User Email */}
      <div className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {cleanCode && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11.5px] font-medium text-[var(--ink-secondary)]">
              10-Char Share Code:
            </span>
            <span
              data-testid={isHeader ? "waiting-share-code" : undefined}
              className="px-2.5 py-1 rounded-md bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#1A1A1A] border border-[var(--border-strong)] font-mono text-[13px] font-bold tracking-[0.08em] text-[var(--ink-primary)] select-all"
            >
              {cleanCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              data-testid={isHeader ? "waiting-copy-code-btn" : undefined}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-[12px] font-semibold text-[var(--ink-primary)] transition-colors whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy Code</span>
                </>
              )}
            </button>
          </div>
        )}

        {canAssignEmail && onAssignEmail && (
          <form
            onSubmit={handleAssignSubmit}
            className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end"
          >
            {bothMissing && (
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setTargetRole("seller")}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    targetRole === "seller"
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Seller
                </button>
                <button
                  type="button"
                  onClick={() => setTargetRole("buyer")}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    targetRole === "buyer"
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Buyer
                </button>
              </div>
            )}

            <div className="relative flex-1 min-w-[200px] max-w-[280px]">
              <Mail
                className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                disabled={assigning}
                aria-label={`Assign active ${targetRole === "seller" ? "Seller" : "Buyer"} email`}
                data-testid={isHeader ? "assign-party-email-input" : undefined}
                placeholder={`Assign active ${targetRole === "seller" ? "Seller" : "Buyer"} email`}
                className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#0B0B0B] border border-[var(--border-strong)] text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <button
              type="submit"
              disabled={assigning || !emailInput.trim()}
              data-testid={isHeader ? "assign-party-email-btn" : undefined}
              className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-[#EA580C] hover:bg-[#D94E07] disabled:opacity-50 text-white text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {assigning
                ? "Verifying…"
                : `Assign ${targetRole === "seller" ? "Seller" : "Buyer"}`}
            </button>
          </form>
        )}
      </div>
    </section>
  );
});
