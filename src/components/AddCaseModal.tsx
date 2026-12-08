"use client";

import React, { useEffect, useState } from "react";
import { Check, Loader2, Search, ShieldCheck, UserCheck, X } from "lucide-react";
import { CreatorRole, NewCustomCaseInput } from "@/lib/cases/custom-cases";
import { parseFlexibleIndianPlate } from "@/lib/rto/kundli";
import { formatIndianPlate } from "@/lib/ui/plain-labels";
import { getCachedRtoLookup, setCachedRtoLookup } from "@/lib/cache/client-cache";

export interface RoleEmailValues {
  broker: string;
  buyer: string;
  seller: string;
}

export interface RoleEmailTouched {
  broker: boolean;
  buyer: boolean;
  seller: boolean;
}

/**
 * Pure helper for New Deal Request role-based email prefill:
 * Only fills the newly selected role's email when that field has NOT been manually edited/cleared,
 * and clears other untouched role emails so only the active role starts pre-filled.
 */
export function applyRoleSwitchEmailDefaults(
  nextRole: CreatorRole,
  loggedInEmail: string,
  current: RoleEmailValues,
  touched: RoleEmailTouched
): RoleEmailValues {
  const cleanEmail = loggedInEmail.trim();
  return {
    broker: touched.broker ? current.broker : nextRole === "broker" ? cleanEmail : "",
    buyer: touched.buyer ? current.buyer : nextRole === "buyer" ? cleanEmail : "",
    seller: touched.seller ? current.seller : nextRole === "seller" ? cleanEmail : "",
  };
}

interface AddCaseModalProps {
  open: boolean;
  nextCaseNumber: number;
  loggedInDisplayName: string;
  defaultBrokerEmail?: string;
  onClose: () => void;
  onSubmit: (
    input: NewCustomCaseInput
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
}

const CREATION_PROGRESS_STEPS = [
  "Fetching Official Vahan Car Kundli...",
  "Generating 10-Char Share Code & Escrow Vault...",
  "Initializing Superlinked SIE Verification...",
] as const;

export function AddCaseModal({
  open,
  nextCaseNumber,
  loggedInDisplayName,
  defaultBrokerEmail = "",
  onClose,
  onSubmit,
}: AddCaseModalProps) {
  const [creatorRole, setCreatorRole] = useState<CreatorRole>("broker");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [carName, setCarName] = useState("");
  const [fetchedRtoOwnerName, setFetchedRtoOwnerName] = useState("");
  const [sellerEmail, setSellerEmail] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [brokerEmail, setBrokerEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState<RoleEmailTouched>({
    broker: false,
    buyer: false,
    seller: false,
  });
  const [agreedPriceInr, setAgreedPriceInr] = useState("");
  const [tokenPaidInr, setTokenPaidInr] = useState("50000");
  const [sellerNote, setSellerNote] = useState("");
  const [fetchingRto, setFetchingRto] = useState(false);
  const [rtoInfoNote, setRtoInfoNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [creatingCaseNumber, setCreatingCaseNumber] = useState<number | null>(null);
  const [creationStepIndex, setCreationStepIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !creating) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [creating, open, onClose]);

  // Pre-fill ONLY the initial role's email once on modal open; never overwrite user edits/clears
  useEffect(() => {
    if (!open) {
      setCreating(false);
      setCreatingCaseNumber(null);
      setCreationStepIndex(0);
      return;
    }
    setError(null);
    setRtoInfoNote(null);
    const freshTouched: RoleEmailTouched = { broker: false, buyer: false, seller: false };
    setEmailTouched(freshTouched);
    const initialEmails = applyRoleSwitchEmailDefaults(
      creatorRole,
      defaultBrokerEmail,
      { broker: "", buyer: "", seller: "" },
      freshTouched
    );
    setBrokerEmail(initialEmails.broker);
    setBuyerEmail(initialEmails.buyer);
    setSellerEmail(initialEmails.seller);
    // Intentionally runs only when the modal opens (not on email state changes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleSelectCreatorRole = (nextRole: CreatorRole) => {
    setCreatorRole(nextRole);
    const nextEmails = applyRoleSwitchEmailDefaults(
      nextRole,
      defaultBrokerEmail,
      { broker: brokerEmail, buyer: buyerEmail, seller: sellerEmail },
      emailTouched
    );
    setBrokerEmail(nextEmails.broker);
    setBuyerEmail(nextEmails.buyer);
    setSellerEmail(nextEmails.seller);
  };

  useEffect(() => {
    if (!creating) return;
    setCreationStepIndex(0);
    const t1 = window.setTimeout(() => setCreationStepIndex(1), 240);
    const t2 = window.setTimeout(() => setCreationStepIndex(2), 520);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [creating]);

  if (!open) return null;

  const handleFetchInfo = async () => {
    const cleaned = vehicleNumber.trim().toUpperCase();
    const parsed = parseFlexibleIndianPlate(cleaned);
    if (!parsed.valid || !parsed.canonical) {
      setError(parsed.error || "Enter a valid Indian vehicle number like MH 03 B 2651.");
      setRtoInfoNote(null);
      return;
    }

    setError(null);
    const cachedKundli = getCachedRtoLookup(parsed.canonical);
    if (cachedKundli) {
      setVehicleNumber(formatIndianPlate(cachedKundli.registrationNumber || parsed.canonical));
      if (cachedKundli.carModel) {
        setCarName(cachedKundli.carModel);
      }
      if (cachedKundli.ownerName) {
        setFetchedRtoOwnerName(cachedKundli.ownerName);
      }
      const loanPart = cachedKundli.loanActive
        ? `Active loan: ${cachedKundli.hypothecationBank}`
        : "No active bank loan";
      setRtoInfoNote(
        `Auto-filled from ${cachedKundli.rtoOffice} · ${cachedKundli.ownershipSerial} · ${loanPart}`
      );
      return;
    }

    setFetchingRto(true);
    setRtoInfoNote(null);
    try {
      const res = await fetch(
        `/api/rto-lookup?reg=${encodeURIComponent(parsed.canonical)}`
      );
      const data = await res.json();
      if (!res.ok || !data.ok || !data.kundli) {
        setError(data.error || "Could not fetch Vahan details for that vehicle number.");
        return;
      }

      setCachedRtoLookup(parsed.canonical, data.kundli);
      setVehicleNumber(formatIndianPlate(data.kundli.registrationNumber || parsed.canonical));
      if (data.kundli.carModel) {
        setCarName(data.kundli.carModel);
      }
      if (data.kundli.ownerName) {
        setFetchedRtoOwnerName(data.kundli.ownerName);
      }
      const loanPart = data.kundli.loanActive
        ? `Active loan: ${data.kundli.hypothecationBank}`
        : "No active bank loan";
      setRtoInfoNote(
        `Auto-filled from ${data.kundli.rtoOffice} · ${data.kundli.ownershipSerial} · ${loanPart}`
      );
    } catch {
      setError("Network error while fetching Vahan car info. You can still type details manually.");
    } finally {
      setFetchingRto(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    const parsedPlate = parseFlexibleIndianPlate(vehicleNumber);
    if (!parsedPlate.valid || !parsedPlate.canonical) {
      setError(parsedPlate.error || "Enter a valid Indian vehicle number like MH 03 B 2651.");
      return;
    }
    if (!carName.trim()) {
      setError("Please enter the Car Model & Year.");
      return;
    }

    const price = Number(agreedPriceInr);
    const token = Number(tokenPaidInr || 0);
    if (!Number.isFinite(price) || price < 1000 || price > 100_000_000) {
      setError("Enter a valid Deal Price in INR (e.g. 650000).");
      return;
    }
    if (!Number.isFinite(token) || token < 0 || token > price) {
      setError("Token Paid must be ₹0 or less than the Deal Price.");
      return;
    }

    const cleanActorName = loggedInDisplayName.trim();
    const resolvedSellerName =
      creatorRole === "seller"
        ? cleanActorName
        : fetchedRtoOwnerName.trim() || "Pending Seller (Share Code)";
    const resolvedBuyerName =
      creatorRole === "buyer" ? cleanActorName : "Pending Buyer (Share Code)";
    const resolvedBrokerName = creatorRole === "broker" ? cleanActorName : undefined;

    setError(null);
    setCreatingCaseNumber(nextCaseNumber);
    setCreating(true);
    try {
      const outcome = await onSubmit({
        vehicleNumber: parsedPlate.canonical,
        carName: carName.trim(),
        sellerName: resolvedSellerName,
        buyerName: resolvedBuyerName,
        ...(resolvedBrokerName ? { brokerName: resolvedBrokerName } : {}),
        userName: cleanActorName || undefined,
        sellerEmail: sellerEmail.trim().toLowerCase(),
        buyerEmail: buyerEmail.trim().toLowerCase(),
        brokerEmail: brokerEmail.trim().toLowerCase(),
        agreedPriceInr: Math.round(price),
        tokenPaidInr: Math.round(token),
        sellerNote: sellerNote.trim(),
        creatorRole,
      });

      if (outcome && outcome.ok === false) {
        setCreating(false);
        setError(outcome.error || "Could not create deal room. Please try again.");
        return;
      }

      setCreatorRole("broker");
      setVehicleNumber("");
      setCarName("");
      setFetchedRtoOwnerName("");
      setSellerEmail("");
      setBuyerEmail("");
      setBrokerEmail("");
      setEmailTouched({ broker: false, buyer: false, seller: false });
      setAgreedPriceInr("");
      setTokenPaidInr("50000");
      setSellerNote("");
      setRtoInfoNote(null);
    } catch {
      setCreating(false);
      setError("Network error while creating Deal Room. Your form details are preserved.");
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-request-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
      onClick={(e) => {
        if (e.target === e.currentTarget && !creating) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border-strong)] shadow-2xl p-5 sm:p-6">
        {creating ? (
          <div
            data-testid="creating-deal-room-overlay"
            className="py-8 px-2 flex flex-col items-center text-center space-y-6"
          >
            {/* Animated Orbital Ring */}
            <div className="relative w-16 h-16 flex items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full border-2 border-[#C84B11]/25"
              />
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#C84B11] border-r-emerald-400 animate-spin"
              />
              <div className="w-11 h-11 rounded-full bg-black border border-white/15 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-[#C84B11]" aria-hidden="true" />
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#C84B11]">
                Case {creatingCaseNumber ?? nextCaseNumber} · {formatIndianPlate(vehicleNumber)}
              </p>
              <h2
                id="new-request-modal-title"
                className="text-[19px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
              >
                Creating Deal Room
              </h2>
              <p className="text-[12.5px] text-[var(--ink-secondary)]">
                Setting up your verified escrow vault &amp; live RTO checklist...
              </p>
            </div>

            <ol className="w-full max-w-sm space-y-2.5 text-left">
              {CREATION_PROGRESS_STEPS.map((label, idx) => {
                const isDone = idx < creationStepIndex;
                const isActive = idx === creationStepIndex;
                return (
                  <li
                    key={label}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border transition-all duration-300 ${
                      isDone
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300"
                        : isActive
                        ? "bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#0A0A0A] border-[#C84B11]/50 text-[var(--ink-primary)]"
                        : "bg-transparent border-[var(--border)] text-[var(--ink-muted)] opacity-60"
                    }`}
                  >
                    {isDone ? (
                      <Check className="w-4 h-4 text-[#10B981] shrink-0" aria-hidden="true" />
                    ) : isActive ? (
                      <Loader2
                        className="w-4 h-4 text-[#C84B11] animate-spin shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full bg-[var(--ink-muted)]/50 mx-1 shrink-0"
                      />
                    )}
                    <span className="text-[12.5px] font-medium">{label}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : (
        <>
        <div className="flex items-start justify-between gap-4 pb-4 mb-4 border-b border-[var(--border)]">
          <div>
            <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.06em] text-[var(--accent)]">
              Case {nextCaseNumber}
            </p>
            <h2
              id="new-request-modal-title"
              className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)] mt-0.5"
            >
              New Deal Request
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-3.5">
          {/* Read-only Signed-in User Identity Pill */}
          {loggedInDisplayName && (
            <div
              data-testid="create-modal-signed-in-pill"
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
                Auto-assigned
              </span>
            </div>
          )}

          {/* Creator Role Picker */}
          <div>
            <span className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1.5">
              Creating Deal As
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                aria-pressed={creatorRole === "broker"}
                onClick={() => handleSelectCreatorRole("broker")}
                className={`h-9 px-2.5 rounded-lg border text-[12.5px] font-medium transition-colors duration-150 ${
                  creatorRole === "broker"
                    ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink-primary)]"
                    : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Broker
              </button>
              <button
                type="button"
                aria-pressed={creatorRole === "buyer"}
                onClick={() => handleSelectCreatorRole("buyer")}
                className={`h-9 px-2.5 rounded-lg border text-[12.5px] font-medium transition-colors duration-150 ${
                  creatorRole === "buyer"
                    ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink-primary)]"
                    : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Buyer
              </button>
              <button
                type="button"
                aria-pressed={creatorRole === "seller"}
                onClick={() => handleSelectCreatorRole("seller")}
                className={`h-9 px-2.5 rounded-lg border text-[12.5px] font-medium transition-colors duration-150 ${
                  creatorRole === "seller"
                    ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink-primary)]"
                    : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Seller
              </button>
            </div>
          </div>

          {/* Vehicle Number + Fetch Info */}
          <div>
            <label
              htmlFor="new-case-vehicle-number"
              className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1.5"
            >
              Vehicle Number
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="new-case-vehicle-number"
                type="text"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                placeholder="MH 03 B 2651"
                required
                className={`${inputClass} font-mono uppercase sm:flex-1`}
              />
              <button
                type="button"
                disabled={fetchingRto}
                onClick={handleFetchInfo}
                className="h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[13px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {fetchingRto ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Fetching...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Fetch Info</span>
                  </>
                )}
              </button>
            </div>
            {rtoInfoNote && (
              <p className="mt-1.5 text-[12px] text-[var(--ok-ink)] font-medium">
                {rtoInfoNote}
              </p>
            )}
          </div>

          {/* Car Model & Year */}
          <div>
            <label
              htmlFor="new-case-car-name"
              className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1.5"
            >
              Car Model &amp; Year
            </label>
            <input
              id="new-case-car-name"
              type="text"
              value={carName}
              onChange={(e) => setCarName(e.target.value)}
              placeholder="Tata Punch Creative 2023"
              required
              className={inputClass}
            />
          </div>

          {/* Deal Price & Token Paid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="new-case-price"
                className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1.5"
              >
                Deal Price (INR)
              </label>
              <input
                id="new-case-price"
                type="number"
                min={1000}
                max={100000000}
                step={1}
                value={agreedPriceInr}
                onChange={(e) => setAgreedPriceInr(e.target.value)}
                placeholder="650000"
                required
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label
                htmlFor="new-case-token"
                className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1.5"
              >
                Token Paid (INR)
              </label>
              <input
                id="new-case-token"
                type="number"
                min={0}
                max={100000000}
                step={1}
                value={tokenPaidInr}
                onChange={(e) => setTokenPaidInr(e.target.value)}
                placeholder="50000"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          {/* Optional Automated Receipt Emails (Broker, Buyer, Seller) */}
          <div className="rounded-xl bg-[var(--bg-subtle)]/60 border border-[var(--border)] p-3 space-y-2.5">
            <p className="text-[11.5px] font-medium text-[var(--ink-secondary)]">
              Automated Receipt Emails{" "}
              <span className="font-normal text-[var(--ink-muted)]">(Optional)</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="new-case-broker-email"
                  className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1"
                >
                  Broker / Creator Email
                </label>
                <input
                  id="new-case-broker-email"
                  type="email"
                  value={brokerEmail}
                  onChange={(e) => {
                    setEmailTouched((prev) => ({ ...prev, broker: true }));
                    setBrokerEmail(e.target.value);
                  }}
                  placeholder="broker@domain.com"
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label
                  htmlFor="new-case-buyer-email"
                  className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1"
                >
                  Buyer Email
                </label>
                <input
                  id="new-case-buyer-email"
                  type="email"
                  value={buyerEmail}
                  onChange={(e) => {
                    setEmailTouched((prev) => ({ ...prev, buyer: true }));
                    setBuyerEmail(e.target.value);
                  }}
                  placeholder="buyer@domain.com"
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label
                  htmlFor="new-case-seller-email"
                  className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1"
                >
                  Seller Email
                </label>
                <input
                  id="new-case-seller-email"
                  type="email"
                  value={sellerEmail}
                  onChange={(e) => {
                    setEmailTouched((prev) => ({ ...prev, seller: true }));
                    setSellerEmail(e.target.value);
                  }}
                  placeholder="seller@domain.com"
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
          </div>

          {/* Optional Seller WhatsApp Note */}
          <div>
            <label
              htmlFor="new-case-seller-note"
              className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1.5"
            >
              Seller WhatsApp Note{" "}
              <span className="font-normal text-[var(--ink-muted)]">(Optional)</span>
            </label>
            <textarea
              id="new-case-seller-note"
              rows={2}
              value={sellerNote}
              onChange={(e) => setSellerNote(e.target.value)}
              placeholder="e.g. RC photo shared, bank NOC ready on delivery day..."
              className="w-full min-h-[68px] px-3 py-2 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors resize-y"
            />
          </div>

          {error && (
            <div
              role="alert"
              data-testid="create-case-error-banner"
              className="rounded-lg bg-[var(--danger-bg)] border border-[var(--danger-ink)]/30 px-3 py-2 text-[12px] font-medium text-[var(--danger-ink)]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="create-deal-submit-btn"
              className="h-10 px-4 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[13px] font-medium active:scale-[0.985] transition-all"
            >
              Create &amp; Open Deal
            </button>
          </div>
        </form>
        </>
        )}
      </div>
    </div>
  );
}
