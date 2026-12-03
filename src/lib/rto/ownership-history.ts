import {
  lookupRtoRegistration,
  RtoOwnershipEntry,
} from "@/lib/rto/lookup";

export type OwnershipRiskTone = "positive" | "neutral" | "warning";

export interface OwnershipHistorySummary {
  registrationNumber: string;
  matchedInRto: boolean;
  totalOwners: number;
  previousOwnersCount: number;
  currentOwnerSerial: number;
  rtoOffice: string;
  stateName: string;
  rcValidUpto: string | null;
  riskTone: OwnershipRiskTone;
  entries: RtoOwnershipEntry[];
}

export function formatOwnerOrdinal(serial: number): string {
  const safe = Math.max(1, Math.floor(serial));
  const mod100 = safe % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${safe}th`;
  switch (safe % 10) {
    case 1:
      return `${safe}st`;
    case 2:
      return `${safe}nd`;
    case 3:
      return `${safe}rd`;
    default:
      return `${safe}th`;
  }
}

export function resolveOwnershipHistory(
  registrationNumber: string,
  hypothecation?: {
    active_on_rc: boolean;
    financier: string | null;
    form_35_noc_verified: boolean;
  }
): OwnershipHistorySummary {
  const lookup = lookupRtoRegistration(registrationNumber);
  const record = lookup.ok && lookup.record ? lookup.record : null;

  if (record && record.matchedInRegistry && record.ownershipHistory && record.ownershipHistory.length > 0) {
    // Sync current owner's hypothecation note dynamically with live deal state (e.g. after Form 35 NOC upload unlocks Case 4)
    const entries: RtoOwnershipEntry[] = record.ownershipHistory.map((entry) => {
      if (!entry.isCurrent || !hypothecation) {
        return { ...entry };
      }
      if (hypothecation.active_on_rc && hypothecation.form_35_noc_verified) {
        return {
          ...entry,
          transferNote: `${hypothecation.financier || "Bank"} loan cleared (Form 35 NOC verified)`,
        };
      }
      if (hypothecation.active_on_rc && !hypothecation.form_35_noc_verified) {
        return {
          ...entry,
          transferNote: `Active loan: ${hypothecation.financier || "Bank"} (Form 35 NOC pending)`,
        };
      }
      return { ...entry };
    });

    const totalOwners = entries.length;
    const previousOwnersCount = Math.max(0, totalOwners - 1);
    const riskTone: OwnershipRiskTone =
      previousOwnersCount === 0
        ? "positive"
        : previousOwnersCount === 1
        ? "neutral"
        : "warning";

    return {
      registrationNumber: record.registrationNumber,
      matchedInRto: true,
      totalOwners,
      previousOwnersCount,
      currentOwnerSerial: totalOwners,
      rtoOffice: record.rtoOffice,
      stateName: record.stateName,
      rcValidUpto: record.rcValidUpto || null,
      riskTone,
      entries,
    };
  }

  const fallbackOffice = record?.rtoOffice || "Indian RTO Registry";
  const fallbackState = record?.stateName || "India";
  const fallbackYear = record?.registrationYear ? String(record.registrationYear) : "RC Date";

  return {
    registrationNumber: record?.registrationNumber || registrationNumber,
    matchedInRto: false,
    totalOwners: 1,
    previousOwnersCount: 0,
    currentOwnerSerial: 1,
    rtoOffice: fallbackOffice,
    stateName: fallbackState,
    rcValidUpto: record?.rcValidUpto || null,
    riskTone: "neutral",
    entries: [
      {
        ownerSerial: 1,
        ownerMasked: "Registered Owner (RC)",
        ownerType: "Individual",
        rtoOffice: fallbackOffice,
        acquiredDate: fallbackYear,
        transferredDate: null,
        isCurrent: true,
        transferNote: "RTO office matched · Verify owner serial on physical RC",
      },
    ],
  };
}
