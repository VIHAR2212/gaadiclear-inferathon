"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Loader2, Search, ShieldCheck, UserCheck, X } from "lucide-react";
import { CreatorRole, NewCustomCaseInput } from "@/lib/cases/custom-cases";
import { parseFlexibleIndianPlate } from "@/lib/rto/kundli";
import { formatIndianPlate } from "@/lib/ui/plain-labels";
import { getCachedRtoLookup, setCachedRtoLookup } from "@/lib/cache/client-cache";

interface AddCaseModalProps {
  open: boolean;
  nextCaseNumber: number;
  loggedInDisplayName: string;
  defaultBrokerEmail?: string;
  authUserId?: string | null;
  authAccessToken?: string | null;
  onClose: () => void;
  onSubmit: (
    input: NewCustomCaseInput
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
}

type EmailFieldKey = "broker" | "buyer" | "seller";

interface EmailVerificationState {
  status: "idle" | "checking" | "valid" | "invalid";
  email: string;
  displayName?: string;
}

const INITIAL_EMAIL_CHECKS: Record<EmailFieldKey, EmailVerificationState> = {
  broker: { status: "idle", email: "" },
  buyer: { status: "idle", email: "" },
  seller: { status: "idle", email: "" },
};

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
  authUserId = null,
  authAccessToken = null,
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
  const [manualEdits, setManualEdits] = useState<{
    broker: boolean;
    buyer: boolean;
    seller: boolean;
  }>({ broker: false, buyer: false, seller: false });
  const [emailChecks, setEmailChecks] = useState<Record<EmailFieldKey, EmailVerificationState>>(
    INITIAL_EMAIL_CHECKS
  );
  const debounceTimersRef = useRef<Record<EmailFieldKey, ReturnType<typeof setTimeout> | null>>({
    broker: null,
    buyer: null,
    seller: null,
  });
  const verifySeqRef = useRef<Record<EmailFieldKey, number>>({ broker: 0, buyer: 0, seller: 0 });
  const prevOpenRef = useRef<boolean>(false);
  const defaultEmailRef = useRef<string>(defaultBrokerEmail);
  defaultEmailRef.current = defaultBrokerEmail;
  const loggedInNameRef = useRef<string>(loggedInDisplayName);
  loggedInNameRef.current = loggedInDisplayName;
  const [agreedPriceInr, setAgreedPriceInr] = useState("");
  const [tokenPaidInr, setTokenPaidInr] = useState("50000");
  const [sellerNote, setSellerNote] = useState("");
  const [fetchingRto, setFetchingRto] = useState(false);
  const [rtoInfoNote, setRtoInfoNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [creatingCaseNumber, setCreatingCaseNumber] = useState<number | null>(null);
  const [creationStepIndex, setCreationStepIndex] = useState(0);

  const clearFieldTimer = (field: EmailFieldKey) => {
    const existing = debounceTimersRef.current[field];
    if (existing) {
      clearTimeout(existing);
      debounceTimersRef.current[field] = null;
    }
  };

  const verifyEmailFieldNow = async (
    field: EmailFieldKey,
    rawValue: string
  ): Promise<EmailVerificationState> => {
    clearFieldTimer(field);
    const trimmed = rawValue.trim().toLowerCase();
    const seq = ++verifySeqRef.current[field];

    if (!trimmed) {
      const idle: EmailVerificationState = { status: "idle", email: "" };
      setEmailChecks((prev) => ({ ...prev, [field]: idle }));
      return idle;
    }

    const ownEmail = defaultEmailRef.current.trim().toLowerCase();
    if (ownEmail && trimmed === ownEmail) {
      const ownValid: EmailVerificationState = {
        status: "valid",
        email: trimmed,
        displayName: loggedInNameRef.current.trim() || undefined,
      };
      setEmailChecks((prev) => ({ ...prev, [field]: ownValid }));
      return ownValid;
    }

    setEmailChecks((prev) => ({
      ...prev,
      [field]: { status: "checking", email: trimmed },
    }));

    try {
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (authAccessToken) {
        headers.Authorization = `Bearer ${authAccessToken}`;
      }
      const res = await fetch("/api/users/verify-email", {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: trimmed,
          ...(authUserId ? { userId: authUserId } : {}),
          ...(ownEmail ? { userEmail: ownEmail } : {}),
          ...(loggedInNameRef.current.trim() ? { userName: loggedInNameRef.current.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => null);
      if (verifySeqRef.current[field] !== seq) {
        return { status: "checking", email: trimmed };
      }
      if (res.ok && data?.exists === true) {
        const validState: EmailVerificationState = {
          status: "valid",
          email: trimmed,
          displayName: typeof data.displayName === "string" ? data.displayName : undefined,
        };
        setEmailChecks((prev) => ({ ...prev, [field]: validState }));
        return validState;
      }
      const invalidState: EmailVerificationState = { status: "invalid", email: trimmed };
      setEmailChecks((prev) => ({ ...prev, [field]: invalidState }));
      return invalidState;
    } catch {
      if (verifySeqRef.current[field] !== seq) {
        return { status: "checking", email: trimmed };
      }
      const invalidState: EmailVerificationState = { status: "invalid", email: trimmed };
      setEmailChecks((prev) => ({ ...prev, [field]: invalidState }));
      return invalidState;
    }
  };

  const scheduleEmailFieldCheck = (field: EmailFieldKey, rawValue: string) => {
    clearFieldTimer(field);
    const trimmed = rawValue.trim().toLowerCase();
    if (!trimmed) {
      verifySeqRef.current[field] += 1;
      setEmailChecks((prev) => ({ ...prev, [field]: { status: "idle", email: "" } }));
      return;
    }
    const ownEmail = defaultEmailRef.current.trim().toLowerCase();
    if (ownEmail && trimmed === ownEmail) {
      verifySeqRef.current[field] += 1;
      setEmailChecks((prev) => ({
        ...prev,
        [field]: {
          status: "valid",
          email: trimmed,
          displayName: loggedInNameRef.current.trim() || undefined,
        },
      }));
      return;
    }
    setEmailChecks((prev) => ({
      ...prev,
      [field]: { status: "checking", email: trimmed },
    }));
    debounceTimersRef.current[field] = setTimeout(() => {
      void verifyEmailFieldNow(field, trimmed);
    }, 450);
  };

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !creating) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [creating, open, onClose]);

  useEffect(() => {
    return () => {
      clearFieldTimer("broker");
      clearFieldTimer("buyer");
      clearFieldTimer("seller");
    };
  }, []);

  // Only sync the initial default role email when the modal transitions closed -> open.
  // Never re-run on email edits, clears, or role switches so manualEdits stay 100% intact.
  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;
    if (!open) {
      clearFieldTimer("broker");
      clearFieldTimer("buyer");
      clearFieldTimer("seller");
      setCreating(false);
      setCreatingCaseNumber(null);
      setCreationStepIndex(0);
      setManualEdits({ broker: false, buyer: false, seller: false });
      setEmailChecks(INITIAL_EMAIL_CHECKS);
      return;
    }
    if (!wasOpen) {
      const cleanDefault = defaultEmailRef.current.trim().toLowerCase();
      setError(null);
      setRtoInfoNote(null);
      setCreatorRole("broker");
      setManualEdits({ broker: false, buyer: false, seller: false });
      setBrokerEmail(cleanDefault);
      setBuyerEmail("");
      setSellerEmail("");
      setEmailChecks({
        broker: cleanDefault
          ? {
              status: "valid",
              email: cleanDefault,
              displayName: loggedInNameRef.current.trim() || undefined,
            }
          : { status: "idle", email: "" },
        buyer: { status: "idle", email: "" },
        seller: { status: "idle", email: "" },
      });
    }
  }, [open]);

  const handleCreatorRoleChange = (nextRole: CreatorRole) => {
    setCreatorRole(nextRole);
    const cleanDefault = defaultEmailRef.current.trim().toLowerCase();
    const ownValidState: EmailVerificationState = cleanDefault
      ? {
          status: "valid",
          email: cleanDefault,
          displayName: loggedInNameRef.current.trim() || undefined,
        }
      : { status: "idle", email: "" };
    const idleState: EmailVerificationState = { status: "idle", email: "" };

    if (!manualEdits.broker) {
      const nextVal = nextRole === "broker" ? cleanDefault : "";
      setBrokerEmail(nextVal);
      clearFieldTimer("broker");
      setEmailChecks((prev) => ({ ...prev, broker: nextVal ? ownValidState : idleState }));
    }
    if (!manualEdits.buyer) {
      const nextVal = nextRole === "buyer" ? cleanDefault : "";
      setBuyerEmail(nextVal);
      clearFieldTimer("buyer");
      setEmailChecks((prev) => ({ ...prev, buyer: nextVal ? ownValidState : idleState }));
    }
    if (!manualEdits.seller) {
      const nextVal = nextRole === "seller" ? cleanDefault : "";
      setSellerEmail(nextVal);
      clearFieldTimer("seller");
      setEmailChecks((prev) => ({ ...prev, seller: nextVal ? ownValidState : idleState }));
    }
  };

  useEffect(() => {
    if (!creating) return;
    setCreationStepIndex(0);
    const t1 = window.setTimeout(() => setCreationStepIndex(1), 420);
    const t2 = window.setTimeout(() => setCreationStepIndex(2), 920);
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
    const applyKundli = (kundli: {
      registrationNumber?: string;
      carModel?: string;
      ownerName?: string;
      loanActive?: boolean;
      hypothecationBank?: string;
      rtoOffice?: string;
      ownershipSerial?: string;
    }) => {
      setVehicleNumber(formatIndianPlate(kundli.registrationNumber || parsed.canonical || cleaned));
      if (kundli.carModel) {
        setCarName(kundli.carModel);
      }
      if (kundli.ownerName) {
        setFetchedRtoOwnerName(kundli.ownerName);
      }
      const loanPart = kundli.loanActive
        ? `Active loan: ${kundli.hypothecationBank}`
        : "No active bank loan";
      setRtoInfoNote(
        `Auto-filled from ${kundli.rtoOffice} · ${kundli.ownershipSerial} · ${loanPart}`
      );
    };

    const cached = getCachedRtoLookup(parsed.canonical);
    if (cached) {
      applyKundli(cached);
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
      applyKundli(data.kundli);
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

    // Block submission if any non-empty email is still checking or not registered in GaadiClear
    const fieldValues: Array<{ key: EmailFieldKey; label: string; value: string }> = [
      { key: "broker", label: "Broker / Creator Email", value: brokerEmail.trim().toLowerCase() },
      { key: "buyer", label: "Buyer Email", value: buyerEmail.trim().toLowerCase() },
      { key: "seller", label: "Seller Email", value: sellerEmail.trim().toLowerCase() },
    ];

    for (const item of fieldValues) {
      if (!item.value) continue;
      let check = emailChecks[item.key];
      if (check.status === "checking") {
        setError(`Still verifying ${item.value} on GaadiClear. Please wait a moment.`);
        return;
      }
      if (check.email !== item.value || check.status === "idle") {
        check = await verifyEmailFieldNow(item.key, item.value);
      }
      if (check.status !== "valid") {
        setError(
          `Email ${item.value} is not a registered GaadiClear user. Only active GaadiClear accounts can be added to a deal.`
        );
        return;
      }
    }

    const cleanActorName = loggedInDisplayName.trim();
    const resolvedSellerName =
      creatorRole === "seller"
        ? cleanActorName
        : emailChecks.seller.status === "valid" && emailChecks.seller.displayName
        ? emailChecks.seller.displayName
        : fetchedRtoOwnerName.trim() || "Pending Seller (Share Code)";
    const resolvedBuyerName =
      creatorRole === "buyer"
        ? cleanActorName
        : emailChecks.buyer.status === "valid" && emailChecks.buyer.displayName
        ? emailChecks.buyer.displayName
        : "Pending Buyer (Share Code)";
    const resolvedBrokerName =
      creatorRole === "broker"
        ? cleanActorName
        : emailChecks.broker.status === "valid" && emailChecks.broker.displayName
        ? emailChecks.broker.displayName
        : undefined;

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
      setManualEdits({ broker: false, buyer: false, seller: false });
      setEmailChecks(INITIAL_EMAIL_CHECKS);
      setAgreedPriceInr("");
      setTokenPaidInr("50000");
      setSellerNote("");
      setRtoInfoNote(null);
    } catch {
      setCreating(false);
      setError("Network error while creating Deal Room. Your form details are preserved.");
    }
  };

  const hasInvalidEmail = (["broker", "buyer", "seller"] as EmailFieldKey[]).some((key) => {
    const val = (key === "broker" ? brokerEmail : key === "buyer" ? buyerEmail : sellerEmail).trim();
    return Boolean(val) && emailChecks[key].status === "invalid";
  });
  const hasCheckingEmail = (["broker", "buyer", "seller"] as EmailFieldKey[]).some((key) => {
    const val = (key === "broker" ? brokerEmail : key === "buyer" ? buyerEmail : sellerEmail).trim();
    return Boolean(val) && emailChecks[key].status === "checking";
  });

  const renderEmailStatus = (field: EmailFieldKey, rawVal: string) => {
    if (!rawVal.trim()) return null;
    const state = emailChecks[field];
    if (state.status === "checking") {
      return (
        <p
          data-testid={`email-status-${field}`}
          className="mt-1 text-[10.5px] text-slate-400 leading-tight"
        >
          Checking GaadiClear account...
        </p>
      );
    }
    if (state.status === "valid") {
      return (
        <p
          data-testid={`email-status-${field}`}
          className="mt-1 text-[10.5px] font-medium text-emerald-600 [html[data-ax-mode='dark']_&]:text-emerald-400 leading-tight"
        >
          ✓ Active GaadiClear user{state.displayName ? ` · ${state.displayName}` : ""}
        </p>
      );
    }
    if (state.status === "invalid") {
      return (
        <p
          data-testid={`email-status-${field}`}
          className="mt-1 text-[10.5px] font-medium text-rose-600 [html[data-ax-mode='dark']_&]:text-rose-400 leading-tight"
        >
          ✗ Email not registered on GaadiClear — ask them to sign up first
        </p>
      );
    }
    return null;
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
                onClick={() => handleCreatorRoleChange("broker")}
                className={`h-9 px-2.5 rounded-lg border text-[12.5px] font-medium transition-colors ${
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
                onClick={() => handleCreatorRoleChange("buyer")}
                className={`h-9 px-2.5 rounded-lg border text-[12.5px] font-medium transition-colors ${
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
                onClick={() => handleCreatorRoleChange("seller")}
                className={`h-9 px-2.5 rounded-lg border text-[12.5px] font-medium transition-colors ${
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
                    const next = e.target.value;
                    setManualEdits((prev) => ({ ...prev, broker: true }));
                    setBrokerEmail(next);
                    scheduleEmailFieldCheck("broker", next);
                  }}
                  onBlur={() => {
                    if (brokerEmail.trim()) {
                      void verifyEmailFieldNow("broker", brokerEmail);
                    }
                  }}
                  placeholder="broker@domain.com"
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
                {renderEmailStatus("broker", brokerEmail)}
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
                    const next = e.target.value;
                    setManualEdits((prev) => ({ ...prev, buyer: true }));
                    setBuyerEmail(next);
                    scheduleEmailFieldCheck("buyer", next);
                  }}
                  onBlur={() => {
                    if (buyerEmail.trim()) {
                      void verifyEmailFieldNow("buyer", buyerEmail);
                    }
                  }}
                  placeholder="buyer@domain.com"
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
                {renderEmailStatus("buyer", buyerEmail)}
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
                    const next = e.target.value;
                    setManualEdits((prev) => ({ ...prev, seller: true }));
                    setSellerEmail(next);
                    scheduleEmailFieldCheck("seller", next);
                  }}
                  onBlur={() => {
                    if (sellerEmail.trim()) {
                      void verifyEmailFieldNow("seller", sellerEmail);
                    }
                  }}
                  placeholder="seller@domain.com"
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
                {renderEmailStatus("seller", sellerEmail)}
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
              disabled={hasInvalidEmail || hasCheckingEmail}
              data-testid="create-deal-submit-btn"
              className="h-10 px-4 rounded-lg bg-[#C84B11] hover:bg-[#D95516] disabled:opacity-45 disabled:cursor-not-allowed text-white text-[13px] font-medium active:scale-[0.985] transition-all"
            >
              {hasCheckingEmail ? "Verifying Email..." : "Create & Open Deal"}
            </button>
          </div>
        </form>
        </>
        )}
      </div>
    </div>
  );
}
