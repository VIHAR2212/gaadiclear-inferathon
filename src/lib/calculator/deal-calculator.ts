import { UiLanguage } from "@/lib/i18n/translations";

export interface CustomDealInput {
  registrationNumber: string;
  modelName: string;
  agreedPriceInr: number;
  tokenPaidInr: number;
  unpaidChallanInr: number;
  hasActiveBankLoan: boolean;
  bankName: string;
  hasForm35Noc: boolean;
}

export interface CustomDealEvaluation {
  normalizedReg: string;
  grossBalanceInr: number;
  challanDeductionInr: number;
  netPayableInr: number;
  payoutUnlocked: boolean;
  lockReason: string | null;
  whatsappMessage: string;
}

function formatRupees(amount: number): string {
  return `₹${Math.max(0, Math.round(amount)).toLocaleString("en-IN")}`;
}

/**
 * Pure, deterministic calculator for everyday Indian used-car buyers to check
 * their own peer-to-peer vehicle deal before transferring money.
 */
export function evaluateCustomCarDeal(
  input: CustomDealInput,
  language: UiLanguage = "en"
): CustomDealEvaluation {
  const normalizedReg =
    input.registrationNumber
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 12) || "YOUR-CAR";

  const price = Math.max(0, Number(input.agreedPriceInr) || 0);
  const token = Math.min(price, Math.max(0, Number(input.tokenPaidInr) || 0));
  const challan = Math.max(0, Number(input.unpaidChallanInr) || 0);

  const grossBalanceInr = Math.max(0, price - token);
  const challanDeductionInr = Math.min(grossBalanceInr, challan);
  const netPayableInr = Math.max(0, grossBalanceInr - challanDeductionInr);

  const bankLabel = input.bankName.trim() || "Bank";
  const blockedByLoan = input.hasActiveBankLoan && !input.hasForm35Noc;
  const blockedByZeroPrice = price <= 0;

  let lockReason: string | null = null;
  if (blockedByZeroPrice) {
    lockReason =
      language === "hi"
        ? "कृपया गाड़ी की तय कीमत डालें।"
        : language === "mr"
        ? "कृपया गाडीची ठरलेली किंमत टाका."
        : "Enter the agreed car price to calculate the safe payout.";
  } else if (blockedByLoan) {
    lockReason =
      language === "hi"
        ? `RC पर ${bankLabel} का लोन सक्रिय है। बिना Form 35 NOC के ${formatRupees(netPayableInr)} का भुगतान न करें।`
        : language === "mr"
        ? `RC वर ${bankLabel} चे कर्ज सुरू आहे. Form 35 NOC शिवाय ${formatRupees(netPayableInr)} पाठवू नका.`
        : `Active ${bankLabel} loan on RC — hold ${formatRupees(netPayableInr)} until verified Form 35 NOC is provided.`;
  }

  const payoutUnlocked = !blockedByLoan && !blockedByZeroPrice;
  const carLabel = input.modelName.trim()
    ? `${input.modelName.trim()} (${normalizedReg})`
    : normalizedReg;

  let whatsappMessage: string;
  if (blockedByLoan) {
    if (language === "hi") {
      whatsappMessage = `नमस्ते, ${carLabel} के लिए तय कीमत ${formatRupees(price)} में से टोकन ${formatRupees(token)} और चालान ${formatRupees(challanDeductionInr)} घटाकर अंतिम राशि ${formatRupees(netPayableInr)} बनती है। RC पर ${bankLabel} का लोन दिख रहा है — कृपया सत्यापित Form 35 NOC भेजें, उसके बाद हम तुरंत पेमेंट जारी कर देंगे।`;
    } else if (language === "mr") {
      whatsappMessage = `नमस्कार, ${carLabel} साठी ठरलेली किंमत ${formatRupees(price)} मधून टोकन ${formatRupees(token)} आणि चलन ${formatRupees(challanDeductionInr)} वजा करून अंतिम रक्कम ${formatRupees(netPayableInr)} होते. RC वर ${bankLabel} चे कर्ज दिसत आहे — कृपया बँकेचा Form 35 NOC पाठवा, त्यानंतर आम्ही लगेच पेमेंट करू.`;
    } else {
      whatsappMessage = `Hello, for ${carLabel}: Agreed price ${formatRupees(price)} minus token ${formatRupees(token)}${challanDeductionInr > 0 ? ` and unpaid challan ${formatRupees(challanDeductionInr)}` : ""} leaves ${formatRupees(netPayableInr)}. Since the RC shows an active ${bankLabel} loan, please share the signed Form 35 NOC first so we can safely release the balance.`;
    }
  } else if (language === "hi") {
    whatsappMessage = `नमस्ते, ${carLabel} के कागज़ात की जांच के अनुसार कुल कीमत ${formatRupees(price)} − टोकन ${formatRupees(token)}${challanDeductionInr > 0 ? ` − बकाया चालान ${formatRupees(challanDeductionInr)}` : ""} = अंतिम भुगतान ${formatRupees(netPayableInr)}। कृपया असली RC और साइन किए Form 29/30 साथ रखें ताकि सुरक्षित भुगतान पूरा किया जा सके।`;
  } else if (language === "mr") {
    whatsappMessage = `नमस्कार, ${carLabel} च्या हिशोबानुसार एकूण किंमत ${formatRupees(price)} − टोकन ${formatRupees(token)}${challanDeductionInr > 0 ? ` − थकीत चलन ${formatRupees(challanDeductionInr)}` : ""} = अंतिम देय रक्कम ${formatRupees(netPayableInr)}. कृपया मूळ RC आणि सही केलेले Form 29/30 सोबत ठेवा म्हणजे सुरक्षित पेमेंट पूर्ण होईल.`;
  } else {
    whatsappMessage = `Hello, for ${carLabel}: Agreed price ${formatRupees(price)} minus token ${formatRupees(token)}${challanDeductionInr > 0 ? ` minus unpaid challan ${formatRupees(challanDeductionInr)}` : ""} = final payable ${formatRupees(netPayableInr)}. Please bring the original RC card and signed Form 29/30 at handover for safe transfer.`;
  }

  return {
    normalizedReg,
    grossBalanceInr,
    challanDeductionInr,
    netPayableInr,
    payoutUnlocked,
    lockReason,
    whatsappMessage,
  };
}
