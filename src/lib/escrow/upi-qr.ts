import QRCode from "qrcode";

/**
 * Non-bank placeholder VPA used strictly in Demo/Preview mode when
 * NEXT_PUBLIC_GAADICLEAR_UPI_VPA is not configured.
 * Avoids impersonating an unregistered live bank handle (e.g. @icici / @hdfcbank).
 */
export const DEFAULT_DEMO_UPI_VPA = "gaadiclear.demo@upi";
// A UPI ID is only a payee address; it cannot hold funds. Holding money until handover
// needs an RBI-authorised escrow / payment aggregator partner.
export const DEFAULT_ESCROW_UPI_PAYEE_NAME = "GaadiClear";
export const MIN_UPI_QR_AMOUNT_INR = 1;

/**
 * NPCI standard UPI limit: ₹1,00,000 per day for P2P and most P2M payments (banks may set
 * lower). The ₹5 lakh per-transaction P2M limit only applies to verified merchants in
 * specified categories (insurance, education, healthcare, government, etc.), which a
 * used-car payment is not. So UPI is only offered for amounts up to ₹1 lakh.
 */
export const UPI_STANDARD_DAILY_LIMIT_INR = 100_000;
/** @deprecated use UPI_STANDARD_DAILY_LIMIT_INR */
export const NPCI_STANDARD_UPI_LIMIT_INR = UPI_STANDARD_DAILY_LIMIT_INR;
export const MAX_UPI_QR_AMOUNT_INR = UPI_STANDARD_DAILY_LIMIT_INR;
/** RTGS minimum is ₹2,00,000 with no upper cap. */
export const RTGS_MIN_AMOUNT_INR = 200_000;
/** IMPS is commonly allowed up to ₹5,00,000 per transaction (bank-dependent). */
export const IMPS_TYPICAL_MAX_INR = 500_000;

export type PaymentRail = "UPI" | "IMPS" | "NEFT" | "RTGS";

export interface BalancePaymentPlan {
  amountInr: number;
  /** UPI QR is offered only when the whole amount fits in the standard ₹1 lakh/day limit. */
  upiAllowed: boolean;
  /** Rails that can carry this amount in one go, best option first. */
  rails: PaymentRail[];
}

/**
 * Picks payment methods that can actually carry `amountInr` in a single transfer.
 * Splitting a large balance into ₹1 lakh UPI "tranches" does not work: the limit is per
 * day, so later tranches fail on the same account the same day.
 */
export function planBalancePayment(amountInr: number): BalancePaymentPlan {
  const amount =
    typeof amountInr === "number" && Number.isFinite(amountInr) && amountInr > 0
      ? Math.round(amountInr)
      : 0;
  const rails: PaymentRail[] = [];
  if (amount > 0 && amount <= UPI_STANDARD_DAILY_LIMIT_INR) rails.push("UPI");
  if (amount >= RTGS_MIN_AMOUNT_INR) rails.push("RTGS");
  if (amount > 0) rails.push("NEFT");
  if (amount > 0 && amount <= IMPS_TYPICAL_MAX_INR) rails.push("IMPS");
  return { amountInr: amount, upiAllowed: rails.includes("UPI"), rails };
}

export interface BankTransferDetails {
  accountName: string;
  accountNumber: string;
  ifsc: string;
  bankName: string;
  isDemo: boolean;
}

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_NUMBER_REGEX = /^\d{9,18}$/;

/**
 * Beneficiary for RTGS / NEFT / IMPS. Configure the licensed escrow partner's collection
 * account via NEXT_PUBLIC_GAADICLEAR_BANK_* env vars; otherwise clearly-marked demo values.
 */
export function getBankTransferDetails(): BankTransferDetails {
  const name = sanitizeUpiText(process.env.NEXT_PUBLIC_GAADICLEAR_BANK_ACCOUNT_NAME?.trim() || "", 60);
  const number = (process.env.NEXT_PUBLIC_GAADICLEAR_BANK_ACCOUNT_NUMBER || "").replace(/\s+/g, "");
  const ifsc = (process.env.NEXT_PUBLIC_GAADICLEAR_BANK_IFSC || "").trim().toUpperCase();
  const bank = sanitizeUpiText(process.env.NEXT_PUBLIC_GAADICLEAR_BANK_NAME?.trim() || "", 60);
  if (name && ACCOUNT_NUMBER_REGEX.test(number) && IFSC_REGEX.test(ifsc)) {
    return { accountName: name, accountNumber: number, ifsc, bankName: bank || ifsc.slice(0, 4), isDemo: false };
  }
  return {
    accountName: "GaadiClear Demo Account",
    accountNumber: "000000000000",
    ifsc: "DEMO0000001",
    bankName: "Demo Bank",
    isDemo: true,
  };
}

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

export interface UpiPaymentUriInput {
  amountInr: number;
  dealId: string;
  registrationNumber?: string;
  payeeVpa?: string;
  payeeName?: string;
  merchantCategoryCode?: string;
  transactionNote?: string;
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
      error:
        input.amountInr > MAX_UPI_QR_AMOUNT_INR
          ? `UPI allows up to ₹${MAX_UPI_QR_AMOUNT_INR.toLocaleString(
              "en-IN"
            )} a day. Use bank transfer (RTGS / NEFT / IMPS) for larger amounts.`
          : `UPI amount must be at least ₹${MIN_UPI_QR_AMOUNT_INR}.`,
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
    "GaadiClear",
    sanitizeUpiText(input.registrationNumber || "", 18),
  ]
    .filter(Boolean)
    .join(" ");

  const transactionNote =
    sanitizeUpiText(input.transactionNote || defaultNote, 60) || "GaadiClear";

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
