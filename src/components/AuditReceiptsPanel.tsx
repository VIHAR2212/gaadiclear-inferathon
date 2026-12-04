"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { formatInr } from "@/lib/ui/plain-labels";
import { AstryxButton, AstryxSurface } from "@/design-system/astryx/primitives";

interface ServerAuditReceipt {
  receipt_id: string;
  deal_id: string;
  case_id: string;
  action: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW" | "ESCROW_FUNDED";
  approved_at: string;
  status: string;
  net_payable_inr: number;
  outgoing_message_text: string;
  hash_algorithm: string;
  snapshot_hash: string;
}

export function AuditReceiptsPanel({
  language,
  userId = null,
  accessToken = null,
}: {
  language: UiLanguage;
  userId?: string | null;
  accessToken?: string | null;
}) {
  const dict = getDictionary(language);
  const r = dict.receipts;

  const [receipts, setReceipts] = useState<ServerAuditReceipt[]>([]);
  const [loading, setLoading] = useState(true);

  const loadReceipts = useCallback(async () => {
    setLoading(true);
    try {
      const headers: HeadersInit = {};
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }
      const query = userId ? `?userId=${encodeURIComponent(userId)}` : "";
      const res = await fetch(`/api/approve${query}`, { headers });
      const data = await res.json();
      if (data.ok && Array.isArray(data.receipts)) {
        setReceipts(data.receipts as ServerAuditReceipt[]);
      }
    } catch {
      // Keep existing receipts
    } finally {
      setLoading(false);
    }
  }, [accessToken, userId]);

  useEffect(() => {
    loadReceipts();
  }, [loadReceipts]);

  return (
    <AstryxSurface as="section" aria-labelledby="receipts-heading" className="p-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--ax-border)]">
        <h2 id="receipts-heading" className="text-lg font-semibold text-[var(--ax-text-primary)]">
          {r.heading}
        </h2>

        <AstryxButton variant="secondary" onClick={loadReceipts} disabled={loading}>
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          {r.refreshBtn}
        </AstryxButton>
      </div>

      {loading && receipts.length === 0 ? (
        <div className="py-10 space-y-3" aria-busy="true">
          <div className="h-12 rounded-lg bg-[var(--ax-surface-subtle)]" />
          <div className="h-12 rounded-lg bg-[var(--ax-surface-subtle)]" />
        </div>
      ) : receipts.length === 0 ? (
        <div className="py-12 text-center max-w-md mx-auto">
          <ShieldCheck
            className="w-8 h-8 text-[var(--ax-text-muted)] mx-auto mb-3"
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold text-[var(--ax-text-primary)]">{r.emptyTitle}</h3>
          <p className="text-xs sm:text-sm text-[var(--ax-text-secondary)] mt-1 leading-relaxed">
            {r.emptyBody}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--ax-border)] text-xs text-[var(--ax-text-muted)]">
                <th className="py-2.5 pr-4 font-semibold">Receipt</th>
                <th className="py-2.5 pr-4 font-semibold">Deal ID</th>
                <th className="py-2.5 pr-4 font-semibold">Action</th>
                <th className="py-2.5 pr-4 font-semibold text-right">Amount</th>
                <th className="py-2.5 font-semibold text-right">Proof ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ax-border)] text-sm">
              {receipts.map((item) => (
                <tr
                  key={item.receipt_id}
                  className="hover:bg-[var(--ax-surface-subtle)] transition-colors"
                >
                  <td className="py-3 pr-4 font-mono text-xs text-[var(--ax-text-primary)] whitespace-nowrap">
                    {item.receipt_id}
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-[var(--ax-text-secondary)] whitespace-nowrap">
                    {item.deal_id}
                  </td>
                  <td className="py-3 pr-4 text-xs font-medium text-[var(--ax-text-primary)] whitespace-nowrap">
                    {item.action === "RELEASE_ESCROW"
                      ? "Escrow Payout"
                      : item.action === "ESCROW_FUNDED"
                      ? "Escrow Locked"
                      : "WhatsApp Reply"}
                  </td>
                  <td className="py-3 pr-4 font-mono tabular-nums text-xs font-semibold text-right text-[var(--ax-positive)] whitespace-nowrap">
                    {formatInr(item.net_payable_inr)}
                  </td>
                  <td className="py-3 font-mono text-xs text-right text-[var(--ax-text-muted)] whitespace-nowrap">
                    {item.snapshot_hash.slice(0, 16)}...
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AstryxSurface>
  );
}
