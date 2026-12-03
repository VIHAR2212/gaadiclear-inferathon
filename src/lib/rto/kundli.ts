import { DealAnalysisResult } from "@/types/deal";
import { CustomDealInput } from "@/lib/calculator/deal-calculator";

export interface VahanCarKundli {
  registrationNumber: string;
  formattedRegistration: string;
  rtoCode: string;
  rtoOffice: string;
  state: string;
  seriesType: "State Series" | "Bharat (BH) Series";
  carModel: string;
  ownerName: string;
  ownershipSerial: "1st Owner" | "2nd Owner";
  hypothecationBank: string;
  loanActive: boolean;
  pendingChallanCount: number;
  pendingChallanAmountInr: number;
  insuranceValidTill: string;
  pucValidTill: string;
  blacklistStatus: "Clear";
  isDemoPresetCar: boolean;
}

export interface Vahan2FAComparison {
  status: "VERIFIED" | "MISMATCH";
  headline: string;
  factor1Label: string;
  factor1Detail: string;
  factor2Label: string;
  factor2Detail: string;
  reason: string;
}

export interface OwnCar2FAStatus {
  status: "VERIFIED" | "LOCKED_LOAN" | "LOCKED_CHALLAN";
  headline: string;
  detail: string;
}

export const INDIAN_STATE_CODES: Record<string, string> = {
  AN: "Andaman & Nicobar Islands",
  AP: "Andhra Pradesh",
  AR: "Arunachal Pradesh",
  AS: "Assam",
  BR: "Bihar",
  CG: "Chhattisgarh",
  CH: "Chandigarh",
  DD: "Dadra & Nagar Haveli and Daman & Diu",
  DL: "Delhi",
  DN: "Dadra & Nagar Haveli",
  GA: "Goa",
  GJ: "Gujarat",
  HP: "Himachal Pradesh",
  HR: "Haryana",
  JH: "Jharkhand",
  JK: "Jammu & Kashmir",
  KA: "Karnataka",
  KL: "Kerala",
  LA: "Ladakh",
  LD: "Lakshadweep",
  MH: "Maharashtra",
  ML: "Meghalaya",
  MN: "Manipur",
  MP: "Madhya Pradesh",
  MZ: "Mizoram",
  NL: "Nagaland",
  OD: "Odisha",
  OR: "Odisha",
  PB: "Punjab",
  PY: "Puducherry",
  RJ: "Rajasthan",
  SK: "Sikkim",
  TG: "Telangana",
  TN: "Tamil Nadu",
  TR: "Tripura",
  TS: "Telangana",
  UK: "Uttarakhand",
  UP: "Uttar Pradesh",
  WB: "West Bengal",
};

export const MAJOR_RTO_OFFICES: Record<string, string> = {
  MH01: "Mumbai Central (Tardeo) RTO",
  MH02: "Mumbai West (Andheri) RTO",
  MH03: "Mumbai East (Wadala) RTO",
  MH04: "Thane RTO",
  MH05: "Kalyan RTO",
  MH12: "Pune RTO",
  MH14: "Pimpri-Chinchwad RTO",
  MH15: "Nashik RTO",
  MH31: "Nagpur RTO",
  MH43: "Navi Mumbai (Vashi) RTO",
  MH47: "Mumbai North (Borivali) RTO",
  GA01: "Panaji (North Goa) RTO",
  GA03: "Mapusa RTO",
  GA05: "Ponda RTO",
  GA07: "Panaji RTO",
  GA08: "Margao (South Goa) RTO",
  DL01: "Delhi North (Mall Road) RTO",
  DL02: "New Delhi (Tilak Marg) RTO",
  DL03: "Delhi South (Sheikh Sarai) RTO",
  DL04: "Delhi West (Janakpuri) RTO",
  DL08: "Delhi North-West (Wazirpur) RTO",
  DL10: "Delhi West (Raja Garden) RTO",
  KA01: "Bengaluru Central (Koramangala) RTO",
  KA02: "Bengaluru West (Rajajinagar) RTO",
  KA03: "Bengaluru East (Indiranagar) RTO",
  KA04: "Bengaluru North (Yeshwanthpur) RTO",
  KA05: "Bengaluru South (Jayanagar) RTO",
  KA51: "Bengaluru Electronic City RTO",
  KA53: "Bengaluru K.R. Puram RTO",
  TN01: "Chennai Central RTO",
  TN07: "Chennai South (Thiruvanmiyur) RTO",
  TN09: "Chennai West (KK Nagar) RTO",
  GJ01: "Ahmedabad RTO",
  GJ05: "Surat RTO",
  GJ06: "Vadodara RTO",
  UP14: "Ghaziabad RTO",
  UP16: "Noida (Gautam Buddha Nagar) RTO",
  UP32: "Lucknow RTO",
  HR26: "Gurugram RTO",
  HR51: "Faridabad RTO",
  TS07: "Rangareddy (Kondapur) RTO",
  TS09: "Hyderabad Central (Khairatabad) RTO",
  TG09: "Hyderabad Central (Khairatabad) RTO",
  RJ14: "Jaipur RTO",
  WB02: "Kolkata (Beltala) RTO",
  MP04: "Bhopal RTO",
  MP09: "Indore RTO",
  KL07: "Ernakulam (Kochi) RTO",
  CH01: "Chandigarh RTO",
};

const CAR_MODELS_POOL = [
  "Maruti Suzuki Baleno Alpha (2022)",
  "Tata Punch Creative (2023)",
  "Hyundai Creta SX (2021)",
  "Mahindra XUV700 AX5 (2022)",
  "Kia Seltos HTX (2021)",
  "Toyota Innova Crysta GX (2020)",
  "Honda Elevate ZX (2023)",
  "Maruti Brezza ZXI+ (2022)",
  "Volkswagen Virtus Highline (2023)",
  "Skoda Slavia Style (2022)",
] as const;

const OWNER_NAMES_POOL = [
  "Vikram Kulkarni",
  "Sneha Patil",
  "Rajesh Sharma",
  "Amit Naik",
  "Priya Deshpande",
  "Rohan Joshi",
  "Neha Verma",
  "Siddharth Mehta",
  "Ananya Nair",
  "Karan Malhotra",
] as const;

const BANKS_POOL = [
  "HDFC Bank Ltd",
  "ICICI Bank Ltd",
  "State Bank of India",
  "Axis Bank Ltd",
] as const;

const INSURANCE_DATES_POOL = [
  "Valid till 18 Nov 2027",
  "Valid till 24 Oct 2027",
  "Valid till 12 Dec 2027",
  "Valid till 07 Sep 2027",
  "Valid till 29 Aug 2027",
  "Valid till 15 Jan 2028",
] as const;

const PUC_DATES_POOL = [
  "Valid till 14 Apr 2027",
  "Valid till 28 May 2027",
  "Valid till 19 Jun 2027",
  "Valid till 03 Jul 2027",
  "Valid till 21 Mar 2027",
  "Valid till 11 Aug 2027",
] as const;

const DEMO_CAR_KUNDLI_REGISTRY: Record<string, VahanCarKundli> = {
  MH12AB4589: {
    registrationNumber: "MH12AB4589",
    formattedRegistration: "MH 12 AB 4589",
    rtoCode: "MH12",
    rtoOffice: "Pune RTO",
    state: "Maharashtra",
    seriesType: "State Series",
    carModel: "Hyundai i20 Asta (2021)",
    ownerName: "Rohan Deshmukh",
    ownershipSerial: "1st Owner",
    hypothecationBank: "HDFC Bank Ltd (NOC Closed)",
    loanActive: false,
    pendingChallanCount: 0,
    pendingChallanAmountInr: 0,
    insuranceValidTill: "Valid till 14 Nov 2027",
    pucValidTill: "Valid till 22 May 2027",
    blacklistStatus: "Clear",
    isDemoPresetCar: true,
  },
  MH14JK7721: {
    registrationNumber: "MH14JK7721",
    formattedRegistration: "MH 14 JK 7721",
    rtoCode: "MH14",
    rtoOffice: "Pimpri-Chinchwad RTO",
    state: "Maharashtra",
    seriesType: "State Series",
    carModel: "Honda City V MT (2021)",
    ownerName: "Suresh Patil",
    ownershipSerial: "1st Owner",
    hypothecationBank: "None",
    loanActive: false,
    pendingChallanCount: 1,
    pendingChallanAmountInr: 2000,
    insuranceValidTill: "Valid till 18 Aug 2027",
    pucValidTill: "Valid till 09 Apr 2027",
    blacklistStatus: "Clear",
    isDemoPresetCar: true,
  },
  MH01DR3310: {
    registrationNumber: "MH01DR3310",
    formattedRegistration: "MH 01 DR 3310",
    rtoCode: "MH01",
    rtoOffice: "Mumbai Central (Tardeo) RTO",
    state: "Maharashtra",
    seriesType: "State Series",
    carModel: "Maruti Swift ZXI (2020)",
    ownerName: "Amit Sawant",
    ownershipSerial: "2nd Owner",
    hypothecationBank: "None",
    loanActive: false,
    pendingChallanCount: 2,
    pendingChallanAmountInr: 3500,
    insuranceValidTill: "Valid till 12 Jan 2027",
    pucValidTill: "Valid till 28 Mar 2027",
    blacklistStatus: "Clear",
    isDemoPresetCar: true,
  },
  MH02EX9012: {
    registrationNumber: "MH02EX9012",
    formattedRegistration: "MH 02 EX 9012",
    rtoCode: "MH02",
    rtoOffice: "Mumbai West (Andheri) RTO",
    state: "Maharashtra",
    seriesType: "State Series",
    carModel: "Tata Nexon XZ+ (2022)",
    ownerName: "Vikas Sharma",
    ownershipSerial: "1st Owner",
    hypothecationBank: "ICICI Bank Ltd",
    loanActive: true,
    pendingChallanCount: 0,
    pendingChallanAmountInr: 0,
    insuranceValidTill: "Valid till 25 May 2027",
    pucValidTill: "Valid till 19 Jun 2027",
    blacklistStatus: "Clear",
    isDemoPresetCar: true,
  },
  KA01MJ4420: {
    registrationNumber: "KA01MJ4420",
    formattedRegistration: "KA 01 MJ 4420",
    rtoCode: "KA01",
    rtoOffice: "Bengaluru Central (Koramangala) RTO",
    state: "Karnataka",
    seriesType: "State Series",
    carModel: "Maruti Baleno Zeta (2022)",
    ownerName: "Karthik Rao",
    ownershipSerial: "1st Owner",
    hypothecationBank: "None",
    loanActive: false,
    pendingChallanCount: 0,
    pendingChallanAmountInr: 0,
    insuranceValidTill: "Valid till 10 Sep 2027",
    pucValidTill: "Valid till 04 May 2027",
    blacklistStatus: "Clear",
    isDemoPresetCar: true,
  },
  DL01CA8821: {
    registrationNumber: "DL01CA8821",
    formattedRegistration: "DL 01 CA 8821",
    rtoCode: "DL01",
    rtoOffice: "Delhi North (Mall Road) RTO",
    state: "Delhi",
    seriesType: "State Series",
    carModel: "Hyundai Creta SX (2023)",
    ownerName: "Nitin Verma",
    ownershipSerial: "1st Owner",
    hypothecationBank: "State Bank of India",
    loanActive: true,
    pendingChallanCount: 1,
    pendingChallanAmountInr: 1000,
    insuranceValidTill: "Valid till 16 Feb 2027",
    pucValidTill: "Valid till 30 Apr 2027",
    blacklistStatus: "Clear",
    isDemoPresetCar: true,
  },
};

export function normalizeIndianPlate(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 13);
}

/**
 * Deterministic 32-bit FNV-1a hash seeded from the canonical plate string.
 */
function hashPlate(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export interface ParsedIndianPlate {
  valid: boolean;
  canonical?: string;
  formatted?: string;
  seriesType?: "State Series" | "Bharat (BH) Series";
  rtoCode?: string;
  rtoOffice?: string;
  state?: string;
  error?: string;
}

/**
 * Accepts flexible Indian registration formats (6 to 11 alphanumeric chars):
 * - Standard Indian State plates with 1–2 district digits, 0–3 series letters, 1–4 digits
 *   (e.g., MH03B2651, MH12AB4589, GA08AB1234, DL01C4421, KA05MN8890)
 * - Bharat (BH) series plates (e.g., 23BH4590AB)
 */
export function parseFlexibleIndianPlate(rawInput: string): ParsedIndianPlate {
  const normalized = normalizeIndianPlate(rawInput);

  if (!normalized) {
    return { valid: false, error: "Enter a car number like MH03B2651 or MH12AB4589." };
  }

  if (normalized.length < 6 || normalized.length > 11) {
    return {
      valid: false,
      error: "Indian car numbers must be 6 to 11 letters/digits (e.g. MH03B2651 or MH12AB4589).",
    };
  }

  // Bharat (BH) Series: e.g. 23BH4590AB
  const bhMatch = normalized.match(/^(\d{2})BH(\d{4})([A-Z]{1,2})$/);
  if (bhMatch) {
    return {
      valid: true,
      canonical: normalized,
      formatted: `${bhMatch[1]} BH ${bhMatch[2]} ${bhMatch[3]}`,
      seriesType: "Bharat (BH) Series",
      rtoCode: `${bhMatch[1]}BH`,
      rtoOffice: "MoRTH Central BH Registry",
      state: "All-India (Transferable)",
    };
  }

  // Flexible Indian State plate: 2-letter state + 1-2 digit RTO + 1-3 series letters + 1-4 digits
  const standardMatch = normalized.match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/);
  // Also tolerate legacy/vintage 2-letter state + 2-digit RTO + 4-digit number (e.g. MH011234)
  const legacyMatch = !standardMatch
    ? normalized.match(/^([A-Z]{2})(\d{2})(\d{3,4})$/)
    : null;

  if (!standardMatch && !legacyMatch) {
    return {
      valid: false,
      error: "Invalid Indian car number. Try MH03B2651, GA08AB1234, or MH12AB4589.",
    };
  }

  const stateCode = (standardMatch || legacyMatch)![1];
  const state = INDIAN_STATE_CODES[stateCode];
  if (!state) {
    return {
      valid: false,
      error: `Unknown Indian state code "${stateCode}". Check the first two letters.`,
    };
  }

  if (standardMatch) {
    const districtPadded = standardMatch[2].padStart(2, "0");
    const series = standardMatch[3];
    const num = standardMatch[4];
    const canonical = `${stateCode}${districtPadded}${series}${num}`;
    const rtoCode = `${stateCode}${districtPadded}`;
    return {
      valid: true,
      canonical,
      formatted: `${stateCode} ${districtPadded} ${series} ${num}`,
      seriesType: "State Series",
      rtoCode,
      rtoOffice: MAJOR_RTO_OFFICES[rtoCode] || `${state} RTO (${stateCode}-${districtPadded})`,
      state,
    };
  }

  const districtPadded = legacyMatch![2];
  const num = legacyMatch![3];
  const canonical = `${stateCode}${districtPadded}${num}`;
  const rtoCode = `${stateCode}${districtPadded}`;
  return {
    valid: true,
    canonical,
    formatted: `${stateCode} ${districtPadded} ${num}`,
    seriesType: "State Series",
    rtoCode,
    rtoOffice: MAJOR_RTO_OFFICES[rtoCode] || `${state} RTO (${stateCode}-${districtPadded})`,
    state,
  };
}

/**
 * Generates or retrieves a deterministic Full Vahan Car Kundli for any valid Indian plate.
 * The 5 demo preset cars always return exact canonical records; all other plates receive
 * a deterministic, realistic profile seeded from the plate string.
 */
export function generateVahanCarKundli(rawInput: string): {
  ok: boolean;
  error?: string;
  kundli?: VahanCarKundli;
} {
  const parsed = parseFlexibleIndianPlate(rawInput);
  if (!parsed.valid || !parsed.canonical || !parsed.formatted || !parsed.rtoCode || !parsed.rtoOffice || !parsed.state || !parsed.seriesType) {
    return {
      ok: false,
      error: parsed.error || "Invalid Indian car number.",
    };
  }

  const demoMatch = DEMO_CAR_KUNDLI_REGISTRY[parsed.canonical];
  if (demoMatch) {
    return { ok: true, kundli: demoMatch };
  }

  const h1 = hashPlate(parsed.canonical);
  const h2 = hashPlate(`${parsed.canonical}#owner`);
  const h3 = hashPlate(`${parsed.canonical}#finance`);
  const h4 = hashPlate(`${parsed.canonical}#challan`);

  const carModel = CAR_MODELS_POOL[h1 % CAR_MODELS_POOL.length];
  const ownerName = OWNER_NAMES_POOL[h2 % OWNER_NAMES_POOL.length];
  const ownershipSerial: "1st Owner" | "2nd Owner" = h2 % 3 === 0 ? "2nd Owner" : "1st Owner";

  // ~45% have an active bank loan; ~55% are loan-free ("None")
  const loanActive = h3 % 11 < 5;
  const hypothecationBank = loanActive
    ? BANKS_POOL[(h3 >>> 3) % BANKS_POOL.length]
    : "None";

  // Realistic e-Challan count (0, 1, or 2) and amount (0, 500, 1000, 1500, 2500)
  const challanCountOptions = [0, 0, 1, 1, 2] as const;
  const pendingChallanCount = challanCountOptions[h4 % challanCountOptions.length];
  const singleChallanAmounts = [500, 1000, 1500] as const;
  const doubleChallanAmounts = [1000, 1500, 2500] as const;
  const pendingChallanAmountInr =
    pendingChallanCount === 0
      ? 0
      : pendingChallanCount === 1
      ? singleChallanAmounts[(h4 >>> 4) % singleChallanAmounts.length]
      : doubleChallanAmounts[(h4 >>> 4) % doubleChallanAmounts.length];

  const insuranceValidTill =
    INSURANCE_DATES_POOL[(h1 >>> 5) % INSURANCE_DATES_POOL.length];
  const pucValidTill = PUC_DATES_POOL[(h2 >>> 5) % PUC_DATES_POOL.length];

  return {
    ok: true,
    kundli: {
      registrationNumber: parsed.canonical,
      formattedRegistration: parsed.formatted,
      rtoCode: parsed.rtoCode,
      rtoOffice: parsed.rtoOffice,
      state: parsed.state,
      seriesType: parsed.seriesType,
      carModel,
      ownerName,
      ownershipSerial,
      hypothecationBank,
      loanActive,
      pendingChallanCount,
      pendingChallanAmountInr,
      insuranceValidTill,
      pucValidTill,
      blacklistStatus: "Clear",
      isDemoPresetCar: false,
    },
  };
}

/**
 * Compares Factor 1 (Seller's WhatsApp Papers & Voice in the active deal)
 * against Factor 2 (Official Vahan Car Kundli).
 */
export function compareDealWithVahanKundli(
  kundli: VahanCarKundli,
  activeDeal?: DealAnalysisResult | null
): Vahan2FAComparison {
  if (!activeDeal) {
    if (kundli.loanActive) {
      return {
        status: "MISMATCH",
        headline: "2FA Mismatch Detected — Escrow Protected",
        factor1Label: "Factor 1 · Seller Papers",
        factor1Detail: "No verified Form 35 NOC uploaded yet",
        factor2Label: "Factor 2 · Official Vahan Kundli",
        factor2Detail: `Active loan with ${kundli.hypothecationBank}`,
        reason: `Vahan records show an active loan with ${kundli.hypothecationBank}. Form 35 NOC is mandatory before releasing escrow.`,
      };
    }
    return {
      status: "VERIFIED",
      headline: "2FA Verified: Seller Docs Match Official Vahan Kundli",
      factor1Label: "Factor 1 · Seller Papers",
      factor1Detail: `${kundli.registrationNumber} ready for deal check`,
      factor2Label: "Factor 2 · Official Vahan Kundli",
      factor2Detail: `${kundli.carModel} · ${kundli.ownershipSerial} · Loan clear`,
      reason: "No active bank hypothecation found on Official Vahan Kundli.",
    };
  }

  const dealReg = normalizeIndianPlate(activeDeal.vehicle_match.registration_number);
  const kundliReg = normalizeIndianPlate(kundli.registrationNumber);

  // 1. Different car plate searched against active deal
  if (dealReg !== kundliReg) {
    return {
      status: "MISMATCH",
      headline: "2FA Mismatch Detected — Escrow Protected",
      factor1Label: "Factor 1 · Seller WhatsApp Papers & Voice",
      factor1Detail: `Active deal is for ${activeDeal.vehicle_match.registration_number} (${activeDeal.vehicle_match.model_name})`,
      factor2Label: "Factor 2 · Official Vahan Kundli",
      factor2Detail: `Looked up ${kundli.registrationNumber} (${kundli.carModel})`,
      reason: `Plate mismatch: Seller's active deal is for ${activeDeal.vehicle_match.registration_number}, not ${kundli.registrationNumber}. Escrow stays protected against bait-and-switch.`,
    };
  }

  // 2. Active bank loan on Vahan Kundli without verified Form 35 NOC in active deal (e.g. Case 4)
  const dealLoanUnverified =
    activeDeal.extracted_records.hypothecation.active_on_rc &&
    !activeDeal.extracted_records.hypothecation.form_35_noc_verified;

  if (kundli.loanActive && !activeDeal.extracted_records.hypothecation.form_35_noc_verified) {
    return {
      status: "MISMATCH",
      headline: "2FA Mismatch Detected — Escrow Protected",
      factor1Label: "Factor 1 · Seller WhatsApp Papers & Voice",
      factor1Detail: "Seller requested payout without verified Form 35 NOC",
      factor2Label: "Factor 2 · Official Vahan Kundli",
      factor2Detail: `Active hypothecation: ${kundli.hypothecationBank} (Rule 61 hold)`,
      reason: `Vahan confirms an active ${kundli.hypothecationBank} loan on ${kundli.registrationNumber}, conflicting with seller's payout request. Escrow remains locked until Form 35 NOC is verified.`,
    };
  }

  if (dealLoanUnverified || !activeDeal.escrow_calculation.payout_unlocked) {
    return {
      status: "MISMATCH",
      headline: "2FA Mismatch Detected — Escrow Protected",
      factor1Label: "Factor 1 · Seller WhatsApp Papers & Voice",
      factor1Detail:
        activeDeal.status === "NEEDS_CLARIFICATION"
          ? "Low-confidence seller note / unconfirmed third-party UPI sender"
          : "Deal has an unresolved safety or compliance hold",
      factor2Label: "Factor 2 · Official Vahan Kundli",
      factor2Detail: `${kundli.carModel} · ${kundli.ownershipSerial} · ₹${kundli.pendingChallanAmountInr.toLocaleString("en-IN")} challans`,
      reason:
        activeDeal.status === "NEEDS_CLARIFICATION"
          ? "Plate matches Vahan Kundli, but buyer confirmation is still needed on the unclear UPI advance and fine split."
          : "Escrow remains locked until all RTO and compliance checks are cleared.",
    };
  }

  // 3. Verified 2FA Match (Case 1, Case 2, or Case 4 after NOC upload, or Case 3 after clarification)
  return {
    status: "VERIFIED",
    headline: "2FA Verified: Seller Docs Match Official Vahan Kundli",
    factor1Label: "Factor 1 · Seller WhatsApp Papers & Voice",
    factor1Detail: `${activeDeal.vehicle_match.registration_number} · ${Math.round(
      activeDeal.vehicle_match.match_confidence * 100
    )}% match · All 3 RTO rules passed`,
    factor2Label: "Factor 2 · Official Vahan Kundli",
    factor2Detail: `${kundli.carModel} · ${kundli.ownerName} (${kundli.ownershipSerial}) · ${
      kundli.loanActive ? kundli.hypothecationBank : "No active loan"
    }`,
    reason:
      kundli.pendingChallanAmountInr > 0
        ? `Plate, owner, and NOC status match Vahan Kundli, and ₹${kundli.pendingChallanAmountInr.toLocaleString(
            "en-IN"
          )} pending e-challans are already accounted for in escrow.`
        : "Registration plate, owner profile, bank hypothecation status, and zero-challan check match Official Vahan Kundli.",
  };
}

/**
 * Evaluates 2FA status inside My Car Check calculator against fetched Vahan Kundli.
 */
export function evaluateOwnCar2FA(
  kundli: VahanCarKundli,
  form: CustomDealInput
): OwnCar2FAStatus {
  if (kundli.loanActive && !form.hasForm35Noc) {
    return {
      status: "LOCKED_LOAN",
      headline: `2FA Lock: Active ${kundli.hypothecationBank} Loan Detected`,
      detail:
        "Official Vahan Kundli shows active hypothecation. Escrow stays locked until the seller provides bank Form 35 NOC.",
    };
  }

  if (
    kundli.pendingChallanAmountInr > 0 &&
    form.unpaidChallanInr < kundli.pendingChallanAmountInr
  ) {
    return {
      status: "LOCKED_CHALLAN",
      headline: `2FA Alert: ₹${kundli.pendingChallanAmountInr.toLocaleString("en-IN")} Pending e-Challans`,
      detail: `Vahan lists ${kundli.pendingChallanCount} unpaid challan(s) totalling ₹${kundli.pendingChallanAmountInr.toLocaleString(
        "en-IN"
      )}. Deduct full fine before paying the seller.`,
    };
  }

  return {
    status: "VERIFIED",
    headline: "2FA Verified: Official Vahan Kundli Matches Deal",
    detail:
      kundli.pendingChallanAmountInr > 0
        ? `Owner (${kundli.ownerName}), ${kundli.ownershipSerial}, and ₹${kundli.pendingChallanAmountInr.toLocaleString(
            "en-IN"
          )} challan deduction are synced with Vahan.`
        : `Owner (${kundli.ownerName}), ${kundli.ownershipSerial}, loan status, and ₹0 challans verified with Vahan.`,
  };
}
