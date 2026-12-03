export type RtoLookupStatus =
  | "CLEAR"
  | "LOAN_ACTIVE"
  | "FINES_PENDING"
  | "OFFICE_ONLY";

export interface RtoOwnershipEntry {
  ownerSerial: number;
  ownerMasked: string;
  ownerType: "Individual" | "Corporate Lease";
  rtoOffice: string;
  acquiredDate: string;
  transferredDate: string | null;
  isCurrent: boolean;
  transferNote?: string;
}

export interface RtoVehicleRecord {
  registrationNumber: string;
  formattedRegistration: string;
  matchedInRegistry: boolean;
  status: RtoLookupStatus;
  seriesType: "State Series" | "Bharat (BH) Series";
  rtoCode: string;
  rtoOffice: string;
  stateName: string;
  modelName?: string;
  fuelType?: string;
  color?: string;
  registrationYear?: number;
  ownerMasked?: string;
  chassisLast5?: string;
  bankLoan?: {
    active: boolean;
    financier: string | null;
    nocVerified: boolean;
  };
  unpaidChallanInr?: number;
  rcValidUpto?: string;
  insuranceStatus?: string;
  ownershipHistory?: RtoOwnershipEntry[];
  note?: string;
}

export interface RtoLookupResult {
  ok: boolean;
  error?: string;
  record?: RtoVehicleRecord;
}

const INDIAN_STATE_CODES: Record<string, string> = {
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

const MAJOR_RTO_OFFICES: Record<string, string> = {
  MH01: "Mumbai Central (Tardeo) RTO",
  MH02: "Mumbai West (Andheri) RTO",
  MH03: "Mumbai East (Wadala) RTO",
  MH04: "Thane RTO",
  MH12: "Pune RTO",
  MH14: "Pimpri-Chinchwad RTO",
  MH43: "Navi Mumbai (Vashi) RTO",
  MH47: "Mumbai North (Borivali) RTO",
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
  GA07: "Panaji RTO",
};

const VERIFIED_REGISTRY: Record<string, Omit<RtoVehicleRecord, "formattedRegistration" | "matchedInRegistry" | "seriesType">> = {
  MH12AB4589: {
    registrationNumber: "MH12AB4589",
    status: "CLEAR",
    rtoCode: "MH12",
    rtoOffice: "Pune RTO",
    stateName: "Maharashtra",
    modelName: "Hyundai i20 Asta (2021)",
    fuelType: "Petrol",
    color: "White",
    registrationYear: 2021,
    ownerMasked: "R***n Deshmukh",
    chassisLast5: "94821",
    bankLoan: {
      active: false,
      financier: "HDFC Bank Ltd",
      nocVerified: true,
    },
    unpaidChallanInr: 0,
    rcValidUpto: "Mar 2036",
    insuranceStatus: "Active (Nov 2026)",
    ownershipHistory: [
      {
        ownerSerial: 1,
        ownerMasked: "R***n Deshmukh",
        ownerType: "Individual",
        rtoOffice: "Pune RTO",
        acquiredDate: "Mar 2021",
        transferredDate: null,
        isCurrent: true,
        transferNote: "Original registration · Loan closed (Form 35 NOC)",
      },
    ],
  },
  MH14JK7721: {
    registrationNumber: "MH14JK7721",
    status: "FINES_PENDING",
    rtoCode: "MH14",
    rtoOffice: "Pimpri-Chinchwad RTO",
    stateName: "Maharashtra",
    modelName: "Honda City V MT (2021)",
    fuelType: "Petrol",
    color: "Silver",
    registrationYear: 2021,
    ownerMasked: "S***h Patil",
    chassisLast5: "61209",
    bankLoan: {
      active: false,
      financier: null,
      nocVerified: true,
    },
    unpaidChallanInr: 2000,
    rcValidUpto: "Jul 2036",
    insuranceStatus: "Active (Aug 2026)",
    ownershipHistory: [
      {
        ownerSerial: 1,
        ownerMasked: "M***s Kulkarni",
        ownerType: "Individual",
        rtoOffice: "Pimpri-Chinchwad RTO",
        acquiredDate: "Jul 2021",
        transferredDate: "Feb 2024",
        isCurrent: false,
        transferNote: "First purchase · Transferred via Form 29/30",
      },
      {
        ownerSerial: 2,
        ownerMasked: "S***h Patil",
        ownerType: "Individual",
        rtoOffice: "Pimpri-Chinchwad RTO",
        acquiredDate: "Feb 2024",
        transferredDate: null,
        isCurrent: true,
        transferNote: "Current registered seller",
      },
    ],
  },
  MH01DR3310: {
    registrationNumber: "MH01DR3310",
    status: "FINES_PENDING",
    rtoCode: "MH01",
    rtoOffice: "Mumbai Central (Tardeo) RTO",
    stateName: "Maharashtra",
    modelName: "Maruti Swift ZXI (2020)",
    fuelType: "Petrol",
    color: "Red",
    registrationYear: 2020,
    ownerMasked: "A***t Sawant",
    chassisLast5: "11042",
    bankLoan: {
      active: false,
      financier: null,
      nocVerified: true,
    },
    unpaidChallanInr: 3500,
    rcValidUpto: "Jan 2035",
    insuranceStatus: "Active (Jan 2027)",
    ownershipHistory: [
      {
        ownerSerial: 1,
        ownerMasked: "P***a Mehta",
        ownerType: "Corporate Lease",
        rtoOffice: "Mumbai Central (Tardeo) RTO",
        acquiredDate: "Jan 2020",
        transferredDate: "Aug 2022",
        isCurrent: false,
        transferNote: "Company lease buyout",
      },
      {
        ownerSerial: 2,
        ownerMasked: "D***k Nair",
        ownerType: "Individual",
        rtoOffice: "Mumbai Central (Tardeo) RTO",
        acquiredDate: "Aug 2022",
        transferredDate: "Nov 2024",
        isCurrent: false,
        transferNote: "Transferred via Form 29/30",
      },
      {
        ownerSerial: 3,
        ownerMasked: "A***t Sawant",
        ownerType: "Individual",
        rtoOffice: "Mumbai Central (Tardeo) RTO",
        acquiredDate: "Nov 2024",
        transferredDate: null,
        isCurrent: true,
        transferNote: "Current registered seller",
      },
    ],
  },
  MH02EX9012: {
    registrationNumber: "MH02EX9012",
    status: "LOAN_ACTIVE",
    rtoCode: "MH02",
    rtoOffice: "Mumbai West (Andheri) RTO",
    stateName: "Maharashtra",
    modelName: "Tata Nexon XZ+ (2022)",
    fuelType: "Petrol",
    color: "Grey",
    registrationYear: 2022,
    ownerMasked: "V***s Sharma",
    chassisLast5: "01244",
    bankLoan: {
      active: true,
      financier: "ICICI Bank Ltd",
      nocVerified: false,
    },
    unpaidChallanInr: 0,
    rcValidUpto: "May 2037",
    insuranceStatus: "Active (May 2027)",
    ownershipHistory: [
      {
        ownerSerial: 1,
        ownerMasked: "V***s Sharma",
        ownerType: "Individual",
        rtoOffice: "Mumbai West (Andheri) RTO",
        acquiredDate: "May 2022",
        transferredDate: null,
        isCurrent: true,
        transferNote: "Original registration · Active bank hypothecation",
      },
    ],
  },
  KA01MJ4420: {
    registrationNumber: "KA01MJ4420",
    status: "CLEAR",
    rtoCode: "KA01",
    rtoOffice: "Bengaluru Central (Koramangala) RTO",
    stateName: "Karnataka",
    modelName: "Maruti Baleno Zeta (2022)",
    fuelType: "Petrol",
    color: "Blue",
    registrationYear: 2022,
    ownerMasked: "K***k Rao",
    chassisLast5: "77412",
    bankLoan: {
      active: false,
      financier: null,
      nocVerified: true,
    },
    unpaidChallanInr: 0,
    rcValidUpto: "Sep 2037",
    insuranceStatus: "Active (Sep 2026)",
    ownershipHistory: [
      {
        ownerSerial: 1,
        ownerMasked: "K***k Rao",
        ownerType: "Individual",
        rtoOffice: "Bengaluru Central (Koramangala) RTO",
        acquiredDate: "Sep 2022",
        transferredDate: null,
        isCurrent: true,
        transferNote: "Original registration · Single owner",
      },
    ],
  },
  DL01CA8821: {
    registrationNumber: "DL01CA8821",
    status: "LOAN_ACTIVE",
    rtoCode: "DL01",
    rtoOffice: "Delhi North (Mall Road) RTO",
    stateName: "Delhi",
    modelName: "Hyundai Creta SX (2023)",
    fuelType: "Diesel",
    color: "Black",
    registrationYear: 2023,
    ownerMasked: "N***n Verma",
    chassisLast5: "38910",
    bankLoan: {
      active: true,
      financier: "SBI Auto Loan",
      nocVerified: false,
    },
    unpaidChallanInr: 1000,
    rcValidUpto: "Feb 2033",
    insuranceStatus: "Active (Feb 2027)",
    ownershipHistory: [
      {
        ownerSerial: 1,
        ownerMasked: "R***v Malhotra",
        ownerType: "Individual",
        rtoOffice: "Delhi North (Mall Road) RTO",
        acquiredDate: "Feb 2023",
        transferredDate: "Oct 2024",
        isCurrent: false,
        transferNote: "First purchase · Transferred via Form 29/30",
      },
      {
        ownerSerial: 2,
        ownerMasked: "N***n Verma",
        ownerType: "Individual",
        rtoOffice: "Delhi North (Mall Road) RTO",
        acquiredDate: "Oct 2024",
        transferredDate: null,
        isCurrent: true,
        transferNote: "Current registered seller · Active SBI Auto Loan",
      },
    ],
  },
};

export const QUICK_SAMPLE_REGISTRATIONS = [
  "MH12AB4589",
  "MH02EX9012",
  "MH14JK7721",
  "KA01MJ4420",
] as const;

export function normalizeRegistrationNumber(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 13);
}

export function formatRegistrationDisplay(normalized: string): string {
  const bhMatch = normalized.match(/^(\d{2})(BH)(\d{4})([A-Z]{1,2})$/);
  if (bhMatch) {
    return `${bhMatch[1]} ${bhMatch[2]} ${bhMatch[3]} ${bhMatch[4]}`;
  }
  const stateMatch = normalized.match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/);
  if (stateMatch) {
    return `${stateMatch[1]} ${stateMatch[2].padStart(2, "0")} ${stateMatch[3]} ${stateMatch[4]}`;
  }
  return normalized;
}

export function lookupRtoRegistration(rawInput: string): RtoLookupResult {
  const normalized = normalizeRegistrationNumber(rawInput);

  if (!normalized) {
    return {
      ok: false,
      error: "Enter a vehicle number like MH12AB4589.",
    };
  }

  // Check Bharat (BH) Series: e.g. 22BH1234AA
  const bhMatch = normalized.match(/^(\d{2})BH(\d{4})([A-Z]{1,2})$/);
  if (bhMatch) {
    return {
      ok: true,
      record: {
        registrationNumber: normalized,
        formattedRegistration: formatRegistrationDisplay(normalized),
        matchedInRegistry: false,
        status: "OFFICE_ONLY",
        seriesType: "Bharat (BH) Series",
        rtoCode: `${bhMatch[1]}BH`,
        rtoOffice: "MoRTH Central BH Registry",
        stateName: "All-India (Transferable)",
        registrationYear: 2000 + Number(bhMatch[1]),
        note: "Valid Bharat Series number. Check Parivahan or upload the RC photo to verify owner, loan, and fines.",
      },
    };
  }

  // Standard Indian State RTO format: e.g. MH12AB4589, DL1CA8821, KA01MJ4420
  const stateMatch = normalized.match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/);
  if (!stateMatch) {
    return {
      ok: false,
      error: "Invalid Indian car number. Try a format like MH12AB4589 or DL01CA8821.",
    };
  }

  const stateCode = stateMatch[1];
  const stateName = INDIAN_STATE_CODES[stateCode];
  if (!stateName) {
    return {
      ok: false,
      error: `Unknown Indian state code "${stateCode}". Check the first two letters.`,
    };
  }

  const districtPadded = stateMatch[2].padStart(2, "0");
  const canonical = `${stateCode}${districtPadded}${stateMatch[3]}${stateMatch[4]}`;
  const rtoCode = `${stateCode}${districtPadded}`;

  const verified = VERIFIED_REGISTRY[canonical];
  if (verified) {
    return {
      ok: true,
      record: {
        ...verified,
        formattedRegistration: formatRegistrationDisplay(canonical),
        matchedInRegistry: true,
        seriesType: "State Series",
      },
    };
  }

  const rtoOffice = MAJOR_RTO_OFFICES[rtoCode] || `${stateName} RTO (${stateCode}-${districtPadded})`;

  return {
    ok: true,
    record: {
      registrationNumber: canonical,
      formattedRegistration: formatRegistrationDisplay(canonical),
      matchedInRegistry: false,
      status: "OFFICE_ONLY",
      seriesType: "State Series",
      rtoCode,
      rtoOffice,
      stateName,
      note: "RTO office matched. Upload the RC card photo or check Parivahan for live loan and fine details.",
    },
  };
}
