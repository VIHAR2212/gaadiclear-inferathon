import QRCode from "qrcode";

export const DEFAULT_ESCROW_UPI_VPA = "gaadiclear.escrow@icici";
export const DEFAULT_ESCROW_UPI_PAYEE_NAME = "GaadiClear Escrow";
export const MIN_UPI_QR_AMOUNT_INR = 1;
export const MAX_UPI_QR_AMOUNT_INR = 50_000_000;
export const NPCI_STANDARD_UPI_LIMIT_INR = 100_000;

export type UpiQrAmountMode = "full" | "upi_tranche";

const UPI_VPA_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9.\-_]{1,127}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

export function isValidUpiVpa(vpa: string): boolean {
  if (typeof vpa !== "string") return false;
  const trimmed = vpa.trim();
  if (trimmed.length < 5 || trimmed.length > 192) return false;
  return UPI_VPA_REGEX.test(trimmed);
}

export function getConfiguredEscrowUpiVpa(): string {
  const envVpa = process.env.NEXT_PUBLIC_GAADICLEAR_UPI_VPA?.trim();
  if (envVpa && isValidUpiVpa(envVpa)) {
    return envVpa;
  }
  return DEFAULT_ESCROW_UPI_VPA;
}

export function getConfiguredEscrowPayeeName(): string {
  const envName = process.env.NEXT_PUBLIC_GAADICLEAR_UPI_NAME?.trim();
  const sanitized = envName ? sanitizeUpiText(envName, 50) : "";
  return sanitized || DEFAULT_ESCROW_UPI_PAYEE_NAME;
}

export function sanitizeUpiText(value: string, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[&?#<>=%"'`\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function sanitizeUpiRef(value: string, maxLength = 35): string {
  if (typeof value !== "string") return "";
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9\-_]/g, "")
    .slice(0, maxLength);
}

export interface UpiQrAmountBreakdown {
  qrAmountInr: number;
  fullEscrowInr: number;
  needsTrancheSplit: boolean;
  trancheCount: number;
  isTrancheMode: boolean;
}

export function computeUpiQrAmount(
  fullEscrowInr: number,
  mode: UpiQrAmountMode = "full"
): UpiQrAmountBreakdown {
  const safeFull =
    typeof fullEscrowInr === "number" && Number.isFinite(fullEscrowInr)
      ? Math.round(fullEscrowInr * 100) / 100
      : 0;
  const needsTrancheSplit = safeFull > NPCI_STANDARD_UPI_LIMIT_INR;
  const trancheCount = needsTrancheSplit
    ? Math.ceil(safeFull / NPCI_STANDARD_UPI_LIMIT_INR)
    : 1;
  const isTrancheMode = mode === "upi_tranche" && needsTrancheSplit;
  const qrAmountInr = isTrancheMode ? NPCI_STANDARD_UPI_LIMIT_INR : safeFull;

  return {
    qrAmountInr,
    fullEscrowInr: safeFull,
    needsTrancheSplit,
    trancheCount,
    isTrancheMode,
  };
}

export interface UpiPaymentUriInput {
  amountInr: number;
  dealId: string;
  registrationNumber?: string;
  payeeVpa?: string;
  payeeName?: string;
  transactionNote?: string;
  trancheLabel?: string;
}

export type UpiPaymentUriResult =
  | {
      valid: true;
      uri: string;
      payeeVpa: string;
      payeeName: string;
      amountInr: number;
      amountFormatted: string;
      transactionRef: string;
      transactionNote: string;
    }
  | {
      valid: false;
      error: string;
    };

/**
 * Builds an NPCI UPI Linking Spec 1.6 compliant `upi://pay?...` deep link
 * with strict VPA validation, amount bounds, and %20 URI encoding.
 */
export function buildUpiPaymentUri(input: UpiPaymentUriInput): UpiPaymentUriResult {
  const payeeVpa = (input.payeeVpa?.trim() || getConfiguredEscrowUpiVpa()).toLowerCase();
  if (!isValidUpiVpa(payeeVpa)) {
    return { valid: false, error: "Invalid escrow UPI ID format." };
  }

  if (
    typeof input.amountInr !== "number" ||
    !Number.isFinite(input.amountInr) ||
    input.amountInr < MIN_UPI_QR_AMOUNT_INR ||
    input.amountInr > MAX_UPI_QR_AMOUNT_INR
  ) {
    return {
      valid: false,
      error: `UPI escrow amount must be between ₹${MIN_UPI_QR_AMOUNT_INR} and ₹${MAX_UPI_QR_AMOUNT_INR.toLocaleString(
        "en-IN"
      )}.`,
    };
  }

  const normalizedAmount = Math.round(input.amountInr * 100) / 100;
  const amountFormatted = normalizedAmount.toFixed(2);
  const payeeName =
    sanitizeUpiText(input.payeeName || getConfiguredEscrowPayeeName(), 50) ||
    DEFAULT_ESCROW_UPI_PAYEE_NAME;

  const cleanReg = sanitizeUpiRef(input.registrationNumber || "", 14);
  const cleanDeal = sanitizeUpiRef(input.dealId || "", 18) || "DEAL";
  const prefixedDeal = cleanDeal.startsWith("GC-") ? cleanDeal : `GC-${cleanDeal}`;
  const transactionRef = sanitizeUpiRef(
    cleanReg ? `${prefixedDeal}-${cleanReg}` : prefixedDeal,
    35
  );

  const defaultNote = [
    "GaadiClear Escrow",
    sanitizeUpiText(input.registrationNumber || "", 18),
    sanitizeUpiText(input.trancheLabel || "", 16),
  ]
    .filter(Boolean)
    .join(" ");

  const transactionNote =
    sanitizeUpiText(input.transactionNote || defaultNote, 60) || "GaadiClear Escrow";

  const params: Array<[string, string]> = [
    ["pa", payeeVpa],
    ["pn", payeeName],
    ["tr", transactionRef],
    ["tn", transactionNote],
    ["am", amountFormatted],
    ["cu", "INR"],
    ["mode", "02"],
  ];

  const query = params
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  const uri = `upi://pay?${query}`;

  if (!uri.startsWith("upi://pay?")) {
    return { valid: false, error: "Generated URI did not match UPI scheme." };
  }

  return {
    valid: true,
    uri,
    payeeVpa,
    payeeName,
    amountInr: normalizedAmount,
    amountFormatted,
    transactionRef,
    transactionNote,
  };
}

/**
 * Generates a crisp PNG data URL QR code strictly for validated `upi://pay?` URIs.
 */
export async function generateUpiQrDataUrl(
  upiUri: string,
  sizePx = 320
): Promise<string> {
  if (typeof upiUri !== "string" || !upiUri.startsWith("upi://pay?")) {
    throw new Error("Refusing to encode non-UPI URI into escrow QR code.");
  }
  const safeSize = Math.min(640, Math.max(160, Math.round(sizePx)));
  return QRCode.toDataURL(upiUri, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: safeSize,
    color: {
      dark: "#111827",
      light: "#FFFFFF",
    },
  });
}

/**
 * Generates an SVG string QR code strictly for validated `upi://pay?` URIs.
 */
export async function generateUpiQrSvg(upiUri: string): Promise<string> {
  if (typeof upiUri !== "string" || !upiUri.startsWith("upi://pay?")) {
    throw new Error("Refusing to encode non-UPI URI into escrow QR code.");
  }
  return QRCode.toString(upiUri, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 2,
    color: {
      dark: "#111827",
      light: "#FFFFFF",
    },
  });
}
