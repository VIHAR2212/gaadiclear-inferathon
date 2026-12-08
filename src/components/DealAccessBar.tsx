"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  Pencil,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import {
  ActiveDealRole,
  canUserEditDealTerms,
  CustomCaseRecord,
  resolveUserDealRole,
} from "@/lib/cases/custom-cases";

interface DealAccessBarProps {
  record: CustomCaseRecord;
  currentUserId: string | null;
  activeRole?: ActiveDealRole;
  isSold?: boolean;
  saving?: boolean;
  onTogglePermission: (
    field: "buyerCanEdit" | "sellerCanEdit",
    nextValue: boolean
  ) => Promise<void>;
  onUpdateTerms: (patch: {
    agreedPriceInr: number;
    tokenPaidInr: number;
    sellerNote: string;
    sellerEmail?: string;
    buyerEmail?: string;
    brokerEmail?: string;
  }) => Promise<void>;
}

export function DealAccessBar({
  record,
  currentUserId,
  activeRole,
  isSold = false,
  saving = false,
  onTogglePermission,
  onUpdateTerms,
}: DealAccessBarProps) {
  const [copied, setCopied] = useState(false);
  const [editingTerms, setEditingTerms] = useState(false);
  const [priceDraft, setPriceDraft] = useState(String(record.agreedPriceInr));
  const [tokenDraft, setTokenDraft] = useState(String(record.tokenPaidInr));
  const [noteDraft, setNoteDraft] = useState(record.sellerNote || "");
  const [sellerEmailDraft, setSellerEmailDraft] = useState(record.sellerEmail || "");
  const [buyerEmailDraft, setBuyerEmailDraft] = useState(record.buyerEmail || "");
  const [brokerEmailDraft, setBrokerEmailDraft] = useState(record.brokerEmail || record.userEmail || "");
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    setPriceDraft(String(record.agreedPriceInr));
    setTokenDraft(String(record.tokenPaidInr));
    setNoteDraft(record.sellerNote || "");
    setSellerEmailDraft(record.sellerEmail || "");
    setBuyerEmailDraft(record.buyerEmail || "");
    setBrokerEmailDraft(record.brokerEmail || record.userEmail || "");
    setEditingTerms(false);
    setEditError(null);
  }, [
    record.id,
    record.agreedPriceInr,
    record.tokenPaidInr,
    record.sellerNote,
    record.sellerEmail,
    record.buyerEmail,
    record.brokerEmail,
    record.userEmail,
  ]);

  const resolvedParticipant = resolveUserDealRole(record, currentUserId);
  const effectiveRole: "creator" | "broker" | "buyer" | "seller" | "viewer" =
    activeRole === "seller"
      ? "seller"
      : activeRole === "buyer" && resolvedParticipant !== "creator" && resolvedParticipant !== "broker"
      ? "buyer"
      : activeRole === "broker" && resolvedParticipant !== "creator"
      ? "broker"
      : resolvedParticipant;
  const isLockedSold = isSold || record.dealStatus === "SOLD";
  const isCreator = effectiveRole === "creator";
  const canManagePermissions = isCreator || effectiveRole === "broker";
  const canEdit =
    !isLockedSold &&
    (effectiveRole === "seller"
      ? record.sellerCanEdit
      : effectiveRole === "buyer" && !isCreator
      ? record.buyerCanEdit
      : effectiveRole === "broker"
      ? true
      : canUserEditDealTerms(record, currentUserId));

  const roleLabel =
    effectiveRole === "creator"
      ? record.creatorRole === "buyer"
        ? "Creator / Buyer"
        : record.creatorRole === "seller"
        ? "Creator / Seller"
        : "Creator / Broker"
      : effectiveRole === "broker"
      ? "Broker"
      : effectiveRole === "buyer"
      ? "Buyer"
      : effectiveRole === "seller"
      ? "Seller"
      : "Viewer";

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(record.shareCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSaveTerms = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(priceDraft);
    const token = Number(tokenDraft || 0);
    if (!Number.isFinite(price) || price < 1000 || price > 100_000_000) {
      setEditError("Enter a valid Deal Price in INR.");
      return;
    }
    if (!Number.isFinite(token) || token < 0 || token > price) {
      setEditError("Token Paid must be between ₹0 and the Deal Price.");
      return;
    }
    setEditError(null);
    await onUpdateTerms({
      agreedPriceInr: Math.round(price),
      tokenPaidInr: Math.round(token),
      sellerNote: noteDraft.trim(),
      sellerEmail: sellerEmailDraft.trim().toLowerCase(),
      buyerEmail: buyerEmailDraft.trim().toLowerCase(),
      brokerEmail: brokerEmailDraft.trim().toLowerCase(),
    });
    setEditingTerms(false);
  };

  return (
    <section
      aria-label="Deal Access and 10-Char Share Code"
      data-testid="deal-access-bar"
      className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border)] px-4 py-3 space-y-2.5"
    >
      {/* Top Row: Share Code + Copy + Active Role Badge + Edit Terms trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--ink-muted)]">
            <KeyRound className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>Share Code:</span>
          </span>

          <span
            data-testid="deal-share-code"
            className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[var(--bg-subtle)] border border-[var(--border-strong)] font-mono text-[13px] font-bold tracking-[0.1em] text-[var(--ink-primary)]"
          >
            {record.shareCode}
          </span>

          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-[var(--ok-ink)]" aria-hidden="true" />
                <span className="text-[var(--ok-ink)]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" aria-hidden="true" />
                <span>Copy Code</span>
              </>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span
            data-testid="deal-role-badge"
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[var(--accent-soft)] border border-[var(--accent)]/30 text-[11.5px] font-semibold text-[var(--accent)] whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{roleLabel}</span>
          </span>

          {canEdit && (
            <button
              type="button"
              onClick={() => setEditingTerms((prev) => !prev)}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] text-[11.5px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors"
            >
              <Pencil className="w-3 h-3" aria-hidden="true" />
              <span>{editingTerms ? "Close" : "Edit Terms"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Participant Names Strip (automatically updated from logged-in Creator & Share Code Joiner) */}
      <div
        data-testid="deal-parties-strip"
        className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[var(--ink-muted)] pt-1.5 border-t border-[var(--border)]/60"
      >
        <span>
          Seller:{" "}
          <strong className="font-medium text-[var(--ink-primary)]">{record.sellerName}</strong>
        </span>
        <span>
          Buyer:{" "}
          <strong className="font-medium text-[var(--ink-primary)]">{record.buyerName}</strong>
        </span>
        {record.brokerName && (
          <span>
            Broker:{" "}
            <strong className="font-medium text-[var(--ink-primary)]">{record.brokerName}</strong>
          </span>
        )}
      </div>

      {/* Creator / Broker Live Permission Switches (locked once SOLD) */}
      {canManagePermissions && !isLockedSold && (
        <div className="pt-2.5 border-t border-[var(--border)] flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--ink-muted)] mr-1">
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Permissions:</span>
          </span>

          <button
            type="button"
            role="switch"
            aria-checked={record.buyerCanEdit}
            disabled={saving}
            data-testid="toggle-buyer-edit"
            onClick={() => onTogglePermission("buyerCanEdit", !record.buyerCanEdit)}
            className={`inline-flex items-center gap-2 h-7 px-2.5 rounded-md border text-[11.5px] font-medium transition-colors disabled:opacity-50 ${
              record.buyerCanEdit
                ? "bg-emerald-500/12 border-emerald-500/35 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300"
                : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)]"
            }`}
          >
            <span>Buyer Can Edit Terms:</span>
            <span className="font-mono font-bold uppercase">
              {record.buyerCanEdit ? "ON" : "OFF"}
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={record.sellerCanEdit}
            disabled={saving}
            data-testid="toggle-seller-edit"
            onClick={() => onTogglePermission("sellerCanEdit", !record.sellerCanEdit)}
            className={`inline-flex items-center gap-2 h-7 px-2.5 rounded-md border text-[11.5px] font-medium transition-colors disabled:opacity-50 ${
              record.sellerCanEdit
                ? "bg-emerald-500/12 border-emerald-500/35 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300"
                : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)]"
            }`}
          >
            <span>Seller Can Edit Terms:</span>
            <span className="font-mono font-bold uppercase">
              {record.sellerCanEdit ? "ON" : "OFF"}
            </span>
          </button>
        </div>
      )}

      {isLockedSold && (
        <div
          role="status"
          data-testid="deal-access-sold-lock"
          className="pt-2.5 border-t border-[var(--border)] flex items-center gap-2 text-[12px] font-medium text-emerald-400"
        >
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Deal Completed · Vehicle Marked SOLD · Terms permanently locked</span>
        </div>
      )}

      {/* Seller / Buyer Safe View & Upload Mode Banner when edit terms is OFF */}
      {!isCreator && effectiveRole === "seller" && !record.sellerCanEdit && (
        <div
          data-testid="seller-readonly-badge"
          role="status"
          className="pt-2.5 border-t border-[var(--border)] flex items-center gap-2 text-[12px] font-medium text-[var(--warn-ink)]"
        >
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Seller View &amp; Upload Mode · Agreed price &amp; token stay locked unless Broker enables edit
          </span>
        </div>
      )}

      {!isCreator && effectiveRole === "buyer" && !record.buyerCanEdit && (
        <div
          role="status"
          className="pt-2.5 border-t border-[var(--border)] flex items-center gap-2 text-[12px] font-medium text-[var(--warn-ink)]"
        >
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Buyer View Mode · Creator approval required to edit deal terms
          </span>
        </div>
      )}

      {/* Inline Deal Terms Editor (for Creator, or Buyer/Seller when permitted) */}
      {canEdit && editingTerms && (
        <form
          onSubmit={handleSaveTerms}
          className="pt-2.5 border-t border-[var(--border)] space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="edit-terms-price"
                className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1"
              >
                Agreed Deal Price (INR)
              </label>
              <input
                id="edit-terms-price"
                type="number"
                min={1000}
                max={100000000}
                value={priceDraft}
                onChange={(e) => setPriceDraft(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] font-mono text-[13px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label
                htmlFor="edit-terms-token"
                className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1"
              >
                Token Paid (INR)
              </label>
              <input
                id="edit-terms-token"
                type="number"
                min={0}
                max={100000000}
                value={tokenDraft}
                onChange={(e) => setTokenDraft(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] font-mono text-[13px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-terms-note"
              className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1"
            >
              Deal Note
            </label>
            <input
              id="edit-terms-note"
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Updated deal terms or delivery note..."
              className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label
                htmlFor="edit-terms-seller-email"
                className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1"
              >
                Seller Email
              </label>
              <input
                id="edit-terms-seller-email"
                type="email"
                value={sellerEmailDraft}
                onChange={(e) => setSellerEmailDraft(e.target.value)}
                placeholder="seller@domain.com"
                className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label
                htmlFor="edit-terms-buyer-email"
                className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1"
              >
                Buyer Email
              </label>
              <input
                id="edit-terms-buyer-email"
                type="email"
                value={buyerEmailDraft}
                onChange={(e) => setBuyerEmailDraft(e.target.value)}
                placeholder="buyer@domain.com"
                className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label
                htmlFor="edit-terms-broker-email"
                className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1"
              >
                Broker Email
              </label>
              <input
                id="edit-terms-broker-email"
                type="email"
                value={brokerEmailDraft}
                onChange={(e) => setBrokerEmailDraft(e.target.value)}
                placeholder="broker@domain.com"
                className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          {editError && (
            <p className="text-[12px] text-[var(--danger-ink)] font-medium">{editError}</p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingTerms(false)}
              className="h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--ink-secondary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-8 px-3.5 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[12px] font-medium disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Terms"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
