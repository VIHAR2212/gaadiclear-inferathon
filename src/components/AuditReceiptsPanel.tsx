"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileText, RefreshCw, ShieldCheck } from "lucide-react";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { formatInr } from "@/lib/ui/plain-labels";
import { AstryxButton, AstryxSurface } from "@/design-system/astryx/primitives";
import {
  OfficialReceiptRecord,
  PaymentReceiptFlowType,
  ReceiptRecipient,
} from "@/lib/receipts/email-receipts";
import { DEMO_CASE_PARTIES } from "@/lib/cases/custom-cases";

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

function buildFallbackOfficialReceipt(item: ServerAuditReceipt): OfficialReceiptRecord {
  const msg = item.outgoing_message_text || "";
  let flowType: PaymentReceiptFlowType =
    item.action === "ESCROW_FUNDED" ? "BUYER_TO_ESCROW" : "ESCROW_TO_SELLER";
  if (msg.includes("[DIRECT_PAYMENT]")) {
    flowType = "DIRECT_PAYMENT";
  } else if (msg.includes("[BUYER_TO_ESCROW]")) {
    flowType = "BUYER_TO_ESCROW";
  } else if (msg.includes("[ESCROW_TO_SELLER]")) {
    flowType = "ESCROW_TO_SELLER";
  }

  const demoParty = DEMO_CASE_PARTIES[item.case_id];
  const recipients: ReceiptRecipient[] = [];
  const emailedMatch = msg.match(/Emailed:\s*(.+)$/i);
  if (emailedMatch && emailedMatch[1] && !emailedMatch[1].includes("No emails")) {
    for (const part of emailedMatch[1].split(",")) {
      const [roleRaw, emailRaw] = part.split(":").map((s) => s.trim());
      if (
        (roleRaw === "Seller" || roleRaw === "Buyer" || roleRaw === "Broker") &&
        emailRaw &&
        emailRaw.includes("@")
      ) {
        recipients.push({
          role: roleRaw,
          email: emailRaw,
          bucket: "to",
        });
      }
    }
  }

  const refMatch = msg.match(/Ref\s+([A-Za-z0-9_-]+)/);

  return {
    receiptId: item.receipt_id,
    caseId: item.case_id,
    dealId: item.deal_id,
    regNumber: demoParty?.vehicleNumber || item.deal_id.replace(/^GC-\d{4}-/, "").split("-")[0] || "VERIFIED",
    carModel: demoParty?.carName || "GaadiClear Verified Vehicle",
    flowType,
    amountInr: item.net_payable_inr,
    fullDealBalanceInr: item.net_payable_inr,
    transactionRef: refMatch?.[1] || item.receipt_id,
    sellerName: demoParty?.sellerName || "Registered Seller",
    buyerName: demoParty?.buyerName || "Verified Buyer",
    recipients,
    to: recipients.map((r) => r.email),
    cc: [],
    signatureHash: item.snapshot_hash,
    timestamp: item.approved_at,
    deliveryMode: "LOGGED_AND_READY",
    deliveryNote: "Verified permanent record from GaadiClear Approval History.",
  };
}

export function AuditReceiptsPanel({
  language,
  userId = null,
  accessToken = null,
  officialReceiptsMap = {},
  onViewReceipt,
}: {
  language: UiLanguage;
  userId?: string | null;
  accessToken?: string | null;
  officialReceiptsMap?: Record<string, OfficialReceiptRecord>;
  onViewReceipt?: (receipt: OfficialReceiptRecord) => void;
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

  const combinedReceipts: ServerAuditReceipt[] = React.useMemo(() => {
    const merged = [...receipts];
    const seen = new Set(receipts.map((item) => item.receipt_id));
    for (const official of Object.values(officialReceiptsMap)) {
      if (!official || !official.receiptId || seen.has(official.receiptId)) continue;
      seen.add(official.receiptId);
      const action: ServerAuditReceipt["action"] =
        official.flowType === "BUYER_TO_ESCROW" ? "ESCROW_FUNDED" : "RELEASE_ESCROW";
      merged.push({
        receipt_id: official.receiptId,
        deal_id: official.dealId,
        case_id: official.caseId,
        action,
        approved_at: official.timestamp,
        status: official.flowType === "BUYER_TO_ESCROW" ? "FUNDED_IN_ESCROW" : "READY_FOR_APPROVAL",
        net_payable_inr: official.amountInr,
        outgoing_message_text: `[${official.flowType}] Ref ${official.transactionRef}`,
        hash_algorithm: "HMAC-SHA256",
        snapshot_hash: official.signatureHash,
      });
    }
    merged.sort(
      (a, b) => new Date(b.approved_at).getTime() - new Date(a.approved_at).getTime()
    );
    return merged;
  }, [receipts, officialReceiptsMap]);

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

      {loading && combinedReceipts.length === 0 ? (
        <div className="py-10 space-y-3" aria-busy="true">
          <div className="h-12 rounded-lg bg-[var(--ax-surface-subtle)]" />
          <div className="h-12 rounded-lg bg-[var(--ax-surface-subtle)]" />
        </div>
      ) : combinedReceipts.length === 0 ? (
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
                <th className="py-2.5 pr-3 font-semibold">Receipt</th>
                <th className="py-2.5 pr-3 font-semibold">Deal ID</th>
                <th className="py-2.5 pr-3 font-semibold">Action</th>
                <th className="py-2.5 pr-3 font-semibold text-right">Amount</th>
                <th className="py-2.5 pr-3 font-semibold text-right">Proof ID</th>
                {onViewReceipt && (
                  <th className="py-2.5 font-semibold text-right">Receipt Card</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ax-border)] text-sm">
              {combinedReceipts.map((item) => {
                const isPaymentRow =
                  item.action === "RELEASE_ESCROW" || item.action === "ESCROW_FUNDED";
                const actionLabel = item.outgoing_message_text?.includes("[DIRECT_PAYMENT]")
                  ? "Direct Payment"
                  : item.outgoing_message_text?.includes("[BUYER_TO_ESCROW]") ||
                    item.action === "ESCROW_FUNDED"
                  ? "Escrow Locked"
                  : item.action === "RELEASE_ESCROW"
                  ? "Escrow Payout"
                  : "WhatsApp Reply";

                return (
                  <tr
                    key={item.receipt_id}
                    className="hover:bg-[var(--ax-surface-subtle)] transition-colors"
                  >
                    <td className="py-3 pr-3 font-mono text-[11.5px] text-[var(--ax-text-primary)] whitespace-nowrap">
                      {item.receipt_id}
                    </td>
                    <td className="py-3 pr-3 font-mono text-[11.5px] text-[var(--ax-text-secondary)] whitespace-nowrap">
                      {item.deal_id}
                    </td>
                    <td className="py-3 pr-3 text-xs font-medium text-[var(--ax-text-primary)] whitespace-nowrap">
                      {actionLabel}
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-xs font-semibold text-right text-[var(--ax-positive)] whitespace-nowrap">
                      {formatInr(item.net_payable_inr)}
                    </td>
                    <td className="py-3 pr-3 font-mono text-[11px] text-right text-[var(--ax-text-muted)] whitespace-nowrap">
                      {item.snapshot_hash.slice(0, 10)}...
                    </td>
                    {onViewReceipt && (
                      <td className="py-3 text-right whitespace-nowrap">
                        {isPaymentRow ? (
                          <button
                            type="button"
                            onClick={() =>
                              onViewReceipt(
                                officialReceiptsMap[item.receipt_id] ??
                                  buildFallbackOfficialReceipt(item)
                              )
                            }
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[var(--ax-border)] bg-[var(--ax-surface-subtle)] text-[11.5px] font-medium text-[var(--ax-text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                          >
                            <FileText className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>View Receipt</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[var(--ax-text-muted)]">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AstryxSurface>
  );
}
