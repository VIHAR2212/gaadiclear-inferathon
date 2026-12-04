export type PasswordStrengthLabel = "Weak" | "Fair" | "Good" | "Strong";

export interface PasswordStrengthRule {
  id: "minLength" | "hasUppercase" | "hasNumber" | "hasSpecial";
  label: string;
  passed: boolean;
}

export interface PasswordStrengthResult {
  passedCount: number;
  isStrong: boolean;
  label: PasswordStrengthLabel;
  color: string;
  rules: [
    PasswordStrengthRule,
    PasswordStrengthRule,
    PasswordStrengthRule,
    PasswordStrengthRule,
  ];
}

export const STRONG_PASSWORD_HINT =
  "Use a strong password with 8+ chars, uppercase, number & symbol";

const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UPPERCASE_REGEX = /[A-Z]/;
const NUMBER_REGEX = /[0-9]/;
const SPECIAL_CHAR_REGEX = /[^A-Za-z0-9\s]/;

export function normalizeEmail(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized.length > 254) return false;
  if (/[\r\n\t]/.test(normalized)) return false;
  const atIndex = normalized.indexOf("@");
  if (atIndex <= 0 || atIndex !== normalized.lastIndexOf("@")) return false;
  const domain = normalized.slice(atIndex + 1);
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) {
    return false;
  }
  return BASIC_EMAIL_REGEX.test(normalized);
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const value = typeof password === "string" ? password : "";

  const minLength = value.length >= 8;
  const hasUppercase = UPPERCASE_REGEX.test(value);
  const hasNumber = NUMBER_REGEX.test(value);
  const hasSpecial = SPECIAL_CHAR_REGEX.test(value);

  const rules: PasswordStrengthResult["rules"] = [
    { id: "minLength", label: "8+ chars", passed: minLength },
    { id: "hasUppercase", label: "Uppercase A-Z", passed: hasUppercase },
    { id: "hasNumber", label: "Number 0-9", passed: hasNumber },
    { id: "hasSpecial", label: "Symbol !@#$%", passed: hasSpecial },
  ];

  const passedCount = rules.reduce((acc, r) => acc + (r.passed ? 1 : 0), 0);

  let label: PasswordStrengthLabel = "Weak";
  let color = "#EF4444";

  if (passedCount === 2) {
    label = "Fair";
    color = "#F59E0B";
  } else if (passedCount === 3) {
    label = "Good";
    color = "#38BDF8";
  } else if (passedCount === 4) {
    label = "Strong";
    color = "#10B981";
  }

  return {
    passedCount,
    isStrong: passedCount === 4,
    label,
    color,
    rules,
  };
}

export function isDuplicateUserErrorMessage(rawMessage: string | null | undefined): boolean {
  if (!rawMessage) return false;
  const lower = rawMessage.toLowerCase();
  return (
    lower.includes("already been registered") ||
    lower.includes("already registered") ||
    lower.includes("already exists") ||
    lower.includes("duplicate") ||
    lower.includes("email_exists") ||
    lower.includes("user_already_exists")
  );
}

export function formatFriendlyAuthError(
  rawMessage: string | null | undefined,
  fallback = "Authentication request failed. Please try again."
): string {
  const message = typeof rawMessage === "string" ? rawMessage.trim() : "";
  if (!message) return fallback;

  const lower = message.toLowerCase();

  if (isDuplicateUserErrorMessage(message)) {
    return "An account with this email already exists. Please switch to Sign In.";
  }

  if (
    /email address\s+["']?[^"']+["']?\s+is invalid/i.test(message) ||
    lower.includes("unable to validate email address") ||
    lower.includes("invalid email")
  ) {
    return "Please enter a valid email address (for example, name@example.com) and try again.";
  }

  if (lower.includes("invalid login credentials")) {
    return "Incorrect email or password. Please check your credentials and try again.";
  }

  if (lower.includes("email not confirmed")) {
    return "Your email address is not confirmed yet. Please try creating the account again or contact support.";
  }

  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Too many attempts. Please wait a moment and try again.";
  }

  return message;
}
