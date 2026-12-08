"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  CaseAuditLogEntry,
  formatIstTimestamp,
  getVerdictBadgeMeta,
  toActorRoleBadge,
} from "@/lib/logs/case-logs";

interface CaseLogsPanelProps {
  caseLabel: string;
  vehicleNumber: string;
  logs: CaseAuditLogEntry[];
  loading?: boolean;
  onClose: () => void;
}

export function CaseLogsPanel({
  caseLabel,
  vehicleNumber,
  logs,
  loading = false,
  onClose,
}: CaseLogsPanelProps) {
  return (
    <section
      aria-label={`${caseLabel} Tamper-Proof Audit Logs`}
      data-testid="case-logs-panel"
      className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border)] overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[14.5px] font-semibold text-[var(--ink-primary)] tracking-[-0.01em]">
              {caseLabel} Audit Logs
            </h2>
            <span
              data-testid="case-logs-immutable-pill"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[var(--ink-secondary)] whitespace-nowrap"
            >
              <Lock className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
              <span>Tamper-Proof · Read-Only</span>
            </span>
          </div>
          <p className="text-[12px] text-[var(--ink-muted)]">
            Visible to Broker, Buyer &amp; Seller · Append-only record for {vehicleNumber} (no one can edit or delete entries).
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          data-testid="close-case-logs-btn"
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Deal</span>
        </button>
      </div>

      {/* Log Entries List (Zero Edit or Delete Controls) */}
      <div className="divide-y divide-[var(--border)]">
        {loading && logs.length === 0 ? (
          <div className="px-4 py-8 text-center text-[12.5px] text-[var(--ink-muted)]">
            Loading immutable audit trail…
          </div>
        ) : logs.length === 0 ? (
          <div className="px-4 py-8 text-center text-[12.5px] text-[var(--ink-muted)]">
            No audit events recorded for this deal yet. Every upload, join, term change, and safety check will appear here automatically.
          </div>
        ) : (
          logs.map((entry) => {
            const verdictMeta = getVerdictBadgeMeta(entry.verdict);
            const verdictBadgeClass =
              verdictMeta.tone === "emerald"
                ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300"
                : verdictMeta.tone === "rose"
                ? "bg-rose-500/15 border-rose-500/35 text-rose-700 [html[data-ax-mode='dark']_&]:text-rose-300"
                : "bg-amber-500/15 border-amber-500/35 text-amber-700 [html[data-ax-mode='dark']_&]:text-amber-300";

            const actorRoleBadge = entry.actorRole ?? toActorRoleBadge(entry.role);
            const roleBadgeClass =
              actorRoleBadge === "SELLER"
                ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300"
                : actorRoleBadge === "BUYER"
                ? "bg-sky-500/15 border-sky-500/35 text-sky-700 [html[data-ax-mode='dark']_&]:text-sky-300"
                : "bg-orange-500/15 border-orange-500/35 text-orange-700 [html[data-ax-mode='dark']_&]:text-orange-300";

            return (
              <article
                key={entry.id}
                data-testid="case-log-entry"
                data-verdict={entry.verdict}
                data-actor-role={actorRoleBadge}
                className="px-4 py-3.5 space-y-2"
              >
                {/* Top Meta Row: Role Badge + Participant Name + Email + Fraud/Match Verdict Badge */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      data-testid="case-log-role-badge"
                      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-mono font-bold tracking-[0.04em] uppercase whitespace-nowrap ${roleBadgeClass}`}
                    >
                      {actorRoleBadge}
                    </span>
                    <span
                      data-testid="case-log-actor-name"
                      className="text-[12.5px] font-semibold text-[var(--ink-primary)] truncate"
                    >
                      {entry.actorName}
                    </span>
                    <span
                      data-testid="case-log-actor-email"
                      className="text-[11.5px] font-mono text-[var(--ink-muted)] truncate"
                    >
                      ({entry.actorEmail})
                    </span>
                    {entry.shareCode && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border)] font-mono text-[10.5px] font-semibold text-[var(--ink-secondary)] whitespace-nowrap">
                        {entry.shareCode}
                      </span>
                    )}
                  </div>

                  <span
                    data-testid="case-log-verdict-badge"
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${verdictBadgeClass}`}
                  >
                    {verdictMeta.tone === "emerald" && (
                      <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                    )}
                    {verdictMeta.tone === "rose" && (
                      <ShieldAlert className="w-3 h-3 shrink-0" aria-hidden="true" />
                    )}
                    {verdictMeta.tone === "amber" && (
                      <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                    )}
                    <span>{verdictMeta.label}</span>
                  </span>
                </div>

                {/* Action & Exact Details */}
                <div className="space-y-1">
                  <h3 className="text-[13px] font-semibold text-[var(--ink-primary)] leading-snug">
                    {entry.action}
                  </h3>
                  <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
                    {entry.details}
                  </p>
                </div>

                {/* Footer Row: IST Timestamp & Automated Verdict Reason */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[var(--ink-muted)]">
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums whitespace-nowrap">
                    <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{formatIstTimestamp(entry.createdAt)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 min-w-0 truncate">
                    <ShieldCheck className="w-3 h-3 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
                    <span className="truncate">{entry.verdictReason}</span>
                  </span>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
