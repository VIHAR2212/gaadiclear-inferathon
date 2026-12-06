import QRCode from "qrcode";

/**
 * Non-bank placeholder VPA used strictly in Demo/Preview mode when
 * NEXT_PUBLIC_GAADICLEAR_UPI_VPA is not configured.
 * Avoids impersonating an unregistered live bank handle (e.g. @icici / @hdfcbank).
 */
export const DEFAULT_DEMO_UPI_VPA = "gaadiclear.demo@upi";
export const DEFAULT_ESCROW_UPI_PAYEE_NAME = "GaadiClear Escrow";
export const MIN_UPI_QR_AMOUNT_INR = 1;
export const MAX_UPI_QR_AMOUNT_INR = 50_000_000;
export const NPCI_STANDARD_UPI_LIMIT_INR = 100_000;

export type UpiQrAmountMode = "full" | "upi_tranche";

const UPI_VPA_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9.\-_]{1,127}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;
const UPI_MCC_REGEX = /^\d{4}$/;

export function isValidUpiVpa(vpa: string): boolean {
  if (typeof vpa !== "string") return false;
  const trimmed = vpa.trim();
  if (trimmed.length < 5 || trimmed.length > 192) return false;
  return UPI_VPA_REGEX.test(trimmed);
}

export function getEscrowUpiConfig(): {
  payeeVpa: string;
  payeeName: string;
  merchantCategoryCode: string | null;
  isDemoVpa: boolean;
} {
  const envVpa = process.env.NEXT_PUBLIC_GAADICLEAR_UPI_VPA?.trim();
  const hasConfiguredVpa = Boolean(envVpa && isValidUpiVpa(envVpa));
  const envName = process.env.NEXT_PUBLIC_GAADICLEAR_UPI_NAME?.trim();
  const sanitizedName = envName ? sanitizeUpiText(envName, 50) : "";
  const envMc = process.env.NEXT_PUBLIC_GAADICLEAR_UPI_MC?.trim();
  const merchantCategoryCode = envMc && UPI_MCC_REGEX.test(envMc) ? envMc : null;

  return {
    payeeVpa: hasConfiguredVpa ? envVpa!.toLowerCase() : DEFAULT_DEMO_UPI_VPA,
    payeeName: sanitizedName || DEFAULT_ESCROW_UPI_PAYEE_NAME,
    merchantCategoryCode,
    isDemoVpa: !hasConfiguredVpa,
  };
}

export function getConfiguredEscrowUpiVpa(): string {
  return getEscrowUpiConfig().payeeVpa;
}

export function getConfiguredEscrowPayeeName(): string {
  return getEscrowUpiConfig().payeeName;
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
  merchantCategoryCode?: string;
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
      isDemoVpa: boolean;
    }
  | {
      valid: false;
      error: string;
    };

/**
 * Builds an NPCI UPI Linking Spec 1.6 compliant `upi://pay?...` deep link
 * with strict VPA validation, amount bounds, and %20 URI encoding.
 *
 * Intentionally omits unsigned `mode=02` (which requires a PSP-issued digital
 * `sign` and `orgid` under NPCI guidelines and is otherwise rejected by GPay/PhonePe).
 */
export function buildUpiPaymentUri(input: UpiPaymentUriInput): UpiPaymentUriResult {
  const config = getEscrowUpiConfig();
  const hasExplicitVpa = typeof input.payeeVpa === "string" && input.payeeVpa.trim().length > 0;
  const payeeVpa = (hasExplicitVpa ? input.payeeVpa!.trim() : config.payeeVpa).toLowerCase();
  if (!isValidUpiVpa(payeeVpa)) {
    return { valid: false, error: "Invalid UPI ID format. Use name@bankhandle (e.g. name@okhdfcbank)." };
  }

  const isDemoVpa = payeeVpa === DEFAULT_DEMO_UPI_VPA;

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
    sanitizeUpiText(input.payeeName || config.payeeName, 50) ||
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

  const resolvedMc =
    typeof input.merchantCategoryCode === "string" && UPI_MCC_REGEX.test(input.merchantCategoryCode.trim())
      ? input.merchantCategoryCode.trim()
      : config.merchantCategoryCode;

  const params: Array<[string, string]> = [
    ["pa", payeeVpa],
    ["pn", payeeName],
    ...(resolvedMc ? ([["mc", resolvedMc]] as Array<[string, string]>) : []),
    ["tr", transactionRef],
    ["tn", transactionNote],
    ["am", amountFormatted],
    ["cu", "INR"],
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
    isDemoVpa,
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
