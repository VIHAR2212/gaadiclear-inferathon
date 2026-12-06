const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitWords(n: number): string {
  if (n <= 0) return "";
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitWords(n: number): string {
  if (n <= 0) return "";
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitWords(rem));
  return parts.join(" ");
}

/**
 * Converts an INR integer amount into official Indian English receipt wording
 * using the Indian numbering system (Crore, Lakh, Thousand, Hundred).
 * Example: 450000 -> "Rupees Four Lakh Fifty Thousand Only"
 */
export function formatInrInWords(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  if (safe === 0) {
    return "Rupees Zero Only";
  }

  const parts: string[] = [];
  let remaining = safe;

  const crores = Math.floor(remaining / 10_000_000);
  remaining %= 10_000_000;
  if (crores > 0) {
    parts.push(`${threeDigitWords(crores)} Crore`);
  }

  const lakhs = Math.floor(remaining / 100_000);
  remaining %= 100_000;
  if (lakhs > 0) {
    parts.push(`${twoDigitWords(lakhs)} Lakh`);
  }

  const thousands = Math.floor(remaining / 1_000);
  remaining %= 1_000;
  if (thousands > 0) {
    parts.push(`${twoDigitWords(thousands)} Thousand`);
  }

  if (remaining > 0) {
    parts.push(threeDigitWords(remaining));
  }

  return `Rupees ${parts.join(" ")} Only`;
}
