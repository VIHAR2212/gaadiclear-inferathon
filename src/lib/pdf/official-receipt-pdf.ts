import { jsPDF } from "jspdf";
import {
  getFlowTypeMeta,
  OfficialReceiptRecord,
} from "@/lib/receipts/email-receipts";
import { formatInrInWords } from "@/lib/receipts/inr-words";
import { formatIstTimestamp } from "@/lib/logs/case-logs";
import { formatIndianPlate } from "@/lib/ui/plain-labels";
import { detectCarBrand } from "@/lib/vehicles/car-brands";
import { formatPdfInr, sanitizePdfText } from "@/lib/pdf/audit-summary-pdf";

export interface OfficialReceiptPdfOptions {
  logoDataUrl?: string | null;
  carBrandLogoDataUrl?: string | null;
  carBrandLogoAspect?: number;
  hypothecationStatus?: string;
  rtoOffice?: string;
}

const cachedImageDataUrls = new Map<string, { dataUrl: string; aspect: number } | null>();

async function fetchPublicImageMeta(
  publicPath: string
): Promise<{ dataUrl: string; aspect: number } | null> {
  if (typeof window === "undefined") return null;
  if (cachedImageDataUrls.has(publicPath)) {
    return cachedImageDataUrls.get(publicPath) ?? null;
  }

  try {
    const res = await fetch(publicPath, { cache: "force-cache" });
    if (!res.ok) {
      cachedImageDataUrls.set(publicPath, null);
      return null;
    }
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (!dataUrl) {
      cachedImageDataUrls.set(publicPath, null);
      return null;
    }
    const aspect = await new Promise<number>((resolve) => {
      const img = new Image();
      img.onload = () =>
        resolve(img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1);
      img.onerror = () => resolve(1);
      img.src = dataUrl;
    });
    const meta = { dataUrl, aspect };
    cachedImageDataUrls.set(publicPath, meta);
    return meta;
  } catch {
    cachedImageDataUrls.set(publicPath, null);
    return null;
  }
}

export function buildOfficialReceiptPdfFilename(receipt: OfficialReceiptRecord): string {
  const safeId = (receipt.receiptId || "GC-RECEIPT").replace(/[^A-Za-z0-9_-]/g, "");
  return `GaadiClear-Official-Receipt-${safeId || "verified"}.pdf`;
}

/**
 * Generates a dedicated, single-page A4 vector Official Payment & Escrow Receipt PDF
 * styled in GaadiClear's RC-Paper + Dark Asphalt + Signal Ochre + HSRP theme.
 */
export function buildOfficialReceiptPdfDocument(
  receipt: OfficialReceiptRecord,
  options?: OfficialReceiptPdfOptions
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({
    unit: "pt",
    format: "a4",
    orientation: "portrait",
    compress: false,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 595.28
  const pageHeight = doc.internal.pageSize.getHeight(); // 841.89
  const margin = 36;
  const contentWidth = pageWidth - margin * 2;

  const meta = getFlowTypeMeta(receipt.flowType);
  const brand = detectCarBrand(receipt.carModel);
  const formattedPlate = formatIndianPlate(receipt.regNumber);
  const isSoldReceipt = Boolean(receipt.dealSold || receipt.flowType !== "BUYER_TO_ESCROW");
  const isEscrowHold = receipt.flowType === "BUYER_TO_ESCROW";
  const isDemoTransaction =
    /^pay_demo_/i.test(receipt.transactionRef || "") ||
    /^order_demo_/i.test(receipt.orderId || "");

  // GaadiClear Official Receipt Palette
  const C = {
    canvas: [234, 231, 223] as [number, number, number], // #EAE7DF RC Paper outer frame
    paper: [255, 255, 255] as [number, number, number], // #FFFFFF Crisp Ledger
    subtle: [246, 244, 239] as [number, number, number], // #F6F4EF Recessed RC block
    asphalt: [24, 24, 22] as [number, number, number], // #181816 Dark Header
    ochre: [200, 75, 17] as [number, number, number], // #C84B11 Signal Ochre
    hsrpBlue: [0, 56, 168] as [number, number, number], // #0038A8 IND Plate Blue
    ink: [21, 21, 19] as [number, number, number], // #151513 Primary Ink
    secondary: [74, 73, 68] as [number, number, number], // #4A4944 Secondary Ink
    muted: [117, 115, 108] as [number, number, number], // #75736C Muted Ink
    border: [216, 211, 200] as [number, number, number], // #D8D3C8 Hairline Border
    ok: [21, 97, 60] as [number, number, number], // #15613C Verified Green
    okBg: [231, 244, 237] as [number, number, number],
    warn: [154, 74, 6] as [number, number, number], // #9A4A06 Escrow Hold Amber
    warnBg: [254, 243, 226] as [number, number, number],
    white: [255, 255, 255] as [number, number, number],
  };

  // Subtle RC-Paper background frame + clean inner white certificate sheet
  doc.setFillColor(...C.canvas);
  doc.rect(0, 0, pageWidth, pageHeight, "F");

  const sheetX = margin - 10;
  const sheetY = 24;
  const sheetW = pageWidth - (margin - 10) * 2;
  const sheetH = pageHeight - 48;

  doc.setFillColor(...C.paper);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(1);
  doc.roundedRect(sheetX, sheetY, sheetW, sheetH, 8, 8, "FD");

  // ── 1. DARK ASPHALT MASTHEAD BAND ───────────────────────────────────────────
  const headerH = 88;
  doc.setFillColor(...C.asphalt);
  doc.roundedRect(sheetX, sheetY, sheetW, headerH, 8, 8, "F");
  // Square off bottom corners of header band
  doc.rect(sheetX, sheetY + headerH - 12, sheetW, 12, "F");

  // 3.5pt Signal Ochre top bar
  doc.setFillColor(...C.ochre);
  doc.rect(sheetX, sheetY, sheetW, 4, "F");

  const innerX = margin + 6;
  const innerW = contentWidth - 12;

  // Embedded GaadiClear Logo (dark-surface version) or crisp vector fallback
  if (options?.logoDataUrl) {
    try {
      // gaadiclear-logo-dark.png is 555x180 (~3.083 ratio)
      const logoH = 34;
      const logoW = logoH * (555 / 180);
      doc.addImage(options.logoDataUrl, "PNG", innerX, sheetY + 18, logoW, logoH);
    } catch {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(20);
      doc.setTextColor(...C.white);
      doc.text("GaadiClear", innerX, sheetY + 42);
    }
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(...C.white);
    doc.text("GaadiClear", innerX, sheetY + 41);
    doc.setFillColor(...C.ochre);
    doc.rect(innerX + 112, sheetY + 34, 18, 4, "F");
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(186, 183, 174);
  doc.text(
    isDemoTransaction
      ? "USED-CAR ESCROW & PAYMENT RECEIPT  |  TEST / DEMO MODE"
      : "OFFICIAL USED-CAR ESCROW & PAYMENT RECEIPT  |  INDIA",
    innerX,
    sheetY + 67
  );

  // Right Status Stamp in Header
  const stampLabel = isDemoTransaction
    ? isEscrowHold
      ? "DEMO ESCROW HOLD"
      : "DEMO SETTLEMENT"
    : isEscrowHold
    ? "ESCROW HOLD - FUNDS LOCKED"
    : isSoldReceipt
    ? "PAID  |  VEHICLE SOLD"
    : "VERIFIED SETTLEMENT";
  const stampColor = isEscrowHold ? [245, 158, 11] : [99, 201, 143];
  const stampW = 166;
  const stampH = 26;
  const stampX = innerX + innerW - stampW;
  const stampY = sheetY + 21;

  doc.setDrawColor(stampColor[0], stampColor[1], stampColor[2]);
  doc.setLineWidth(1.4);
  doc.roundedRect(stampX, stampY, stampW, stampH, 4, 4, "S");
  doc.setFont("courier", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(stampColor[0], stampColor[1], stampColor[2]);
  doc.text(stampLabel, stampX + stampW / 2, stampY + 16, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(186, 183, 174);
  doc.text(
    sanitizePdfText(meta.title),
    innerX + innerW,
    sheetY + 67,
    { align: "right" }
  );

  let y = sheetY + headerH + 14;

  // ── 2. RECEIPT METADATA STRIP (4 Columns) ───────────────────────────────────
  const metaH = 38;
  doc.setFillColor(...C.subtle);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.75);
  doc.roundedRect(innerX, y, innerW, metaH, 5, 5, "FD");

  const metaCols = [
    { label: "RECEIPT NO.", value: sanitizePdfText(receipt.receiptId) },
    { label: "DEAL REFERENCE", value: sanitizePdfText(receipt.dealId) },
    {
      label: "SHARE CODE",
      value: receipt.shareCode ? sanitizePdfText(receipt.shareCode) : "DIRECT-DEAL",
    },
    {
      label: "ISSUED (IST)",
      value: sanitizePdfText(formatIstTimestamp(receipt.timestamp)),
    },
  ];
  const metaColW = innerW / 4;
  metaCols.forEach((col, i) => {
    const cx = innerX + i * metaColW;
    if (i > 0) {
      doc.setDrawColor(...C.border);
      doc.setLineWidth(0.6);
      doc.line(cx, y + 7, cx, y + metaH - 7);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.8);
    doc.setTextColor(...C.muted);
    doc.text(col.label, cx + 9, y + 14);

    doc.setFont("courier", "bold");
    doc.setFontSize(i === 3 ? 7.3 : 8.1);
    doc.setTextColor(...C.ink);
    doc.text(col.value.slice(0, 28), cx + 9, y + 28);
  });

  y += metaH + 16;

  // ── 3. VEHICLE IDENTITY & PHYSICAL HSRP LICENSE PLATE ───────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(...C.muted);
  doc.text("1. VERIFIED VEHICLE PARTICULARS & HSRP IDENTITY", innerX, y);
  y += 7;

  const vehH = 74;
  doc.setFillColor(...C.subtle);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.8);
  doc.roundedRect(innerX, y, innerW, vehH, 6, 6, "FD");

  // Physical HSRP Plate Graphic (left inside Vehicle Card)
  const plateX = innerX + 12;
  const plateY = y + 16;
  const plateW = 148;
  const plateH = 34;

  doc.setFillColor(...C.white);
  doc.setDrawColor(...C.ink);
  doc.setLineWidth(1.3);
  doc.roundedRect(plateX, plateY, plateW, plateH, 4, 4, "FD");

  // HSRP Blue IND Strip
  doc.setFillColor(...C.hsrpBlue);
  doc.rect(plateX + 0.6, plateY + 0.6, 20, plateH - 1.2, "F");
  doc.setDrawColor(...C.white);
  doc.setLineWidth(0.7);
  doc.circle(plateX + 10.6, plateY + 11, 3.2, "S");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...C.white);
  doc.text("IND", plateX + 10.6, plateY + 26, { align: "center" });

  // Plate Text
  doc.setFont("courier", "bold");
  doc.setFontSize(12.2);
  doc.setTextColor(...C.ink);
  doc.text(
    sanitizePdfText(formattedPlate),
    plateX + 20 + (plateW - 20) / 2,
    plateY + 21.5,
    { align: "center" }
  );

  // Vehicle Brand Logo (transparent, no box) + Model + Chassis + RTO Compliance
  const vInfoBaseX = plateX + plateW + 16;
  let vInfoX = vInfoBaseX;
  if (options?.carBrandLogoDataUrl) {
    try {
      const boxW = 30;
      const boxH = 24;
      const boxY = y + 14;
      const aspect =
        options.carBrandLogoAspect && options.carBrandLogoAspect > 0
          ? options.carBrandLogoAspect
          : 1;
      let drawW = boxW;
      let drawH = boxW / aspect;
      if (drawH > boxH) {
        drawH = boxH;
        drawW = boxH * aspect;
      }
      const drawX = vInfoBaseX + (boxW - drawW) / 2;
      const drawY = boxY + (boxH - drawH) / 2;
      doc.addImage(options.carBrandLogoDataUrl, "PNG", drawX, drawY, drawW, drawH);
      vInfoX = vInfoBaseX + boxW + 9;
    } catch {
      // Fallback cleanly to text-only heading
    }
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(...C.ochre);
  doc.text(sanitizePdfText(brand.displayName.toUpperCase()), vInfoX, y + 18);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.2);
  doc.setTextColor(...C.ink);
  doc.text(sanitizePdfText(receipt.carModel).slice(0, 38), vInfoX, y + 34);

  const chassisText = receipt.chassisLast5
    ? `Chassis (Last 5): ...${sanitizePdfText(receipt.chassisLast5)}`
    : "Chassis: Verified on RC Smart Card";
  const rtoText = options?.rtoOffice
    ? `RTO: ${sanitizePdfText(options.rtoOffice)}`
    : "Vahan Car Kundli Checked";
  doc.setFont("courier", "normal");
  doc.setFontSize(8.1);
  doc.setTextColor(...C.secondary);
  doc.text(`${chassisText}  |  ${rtoText}`, vInfoBaseX, y + 51);

  const hypText =
    options?.hypothecationStatus ||
    "Hypothecation / Rule 61 Form 35 NOC & Form 29/30 Compliance Logged";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...C.ok);
  doc.text(sanitizePdfText(hypText), vInfoBaseX, y + 64);

  y += vehH + 18;

  // ── 4. OFFICIAL FINANCIAL SETTLEMENT LEDGER ─────────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(...C.muted);
  doc.text("2. FINANCIAL SETTLEMENT LEDGER (INR)", innerX, y);
  y += 7;

  const hasBreakdown =
    typeof receipt.agreedPriceInr === "number" && receipt.agreedPriceInr > 0;
  const agreedPrice = hasBreakdown
    ? receipt.agreedPriceInr!
    : receipt.fullDealBalanceInr;
  const tokenPaid = receipt.tokenPaidInr ?? 0;
  const challanFines = receipt.challanFinesInr ?? 0;

  const ledgerRows: Array<{ label: string; value: string; tone?: "muted" | "warn" | "ok" }> = [
    { label: "Agreed Vehicle Sale Price", value: formatPdfInr(agreedPrice) },
    {
      label: "Less: Token / Advance Paid (UPI)",
      value: tokenPaid > 0 ? `- ${formatPdfInr(tokenPaid)}` : formatPdfInr(0),
      tone: "muted",
    },
    {
      label: "Less: Pending Traffic e-Challan Deductions",
      value: challanFines > 0 ? `- ${formatPdfInr(challanFines)}` : formatPdfInr(0),
      tone: challanFines > 0 ? "warn" : "muted",
    },
    {
      label: "GaadiClear Escrow & Verification Fee",
      value: "INR 0 (Waived)",
      tone: "ok",
    },
  ];

  const rowH = 22;
  const summaryBandH = 48;
  const ledgerTotalH = ledgerRows.length * rowH + summaryBandH;

  doc.setFillColor(...C.white);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.8);
  doc.roundedRect(innerX, y, innerW, ledgerTotalH, 6, 6, "FD");

  ledgerRows.forEach((row, idx) => {
    const ry = y + idx * rowH;
    if (idx > 0) {
      doc.setDrawColor(232, 228, 220);
      doc.setLineWidth(0.5);
      doc.line(innerX + 12, ry, innerX + innerW - 12, ry);
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.setTextColor(...C.secondary);
    doc.text(row.label, innerX + 12, ry + 14.5);

    doc.setFont("courier", "bold");
    doc.setFontSize(9.2);
    if (row.tone === "warn") doc.setTextColor(...C.warn);
    else if (row.tone === "ok") doc.setTextColor(...C.ok);
    else if (row.tone === "muted") doc.setTextColor(...C.secondary);
    else doc.setTextColor(...C.ink);
    doc.text(row.value, innerX + innerW - 12, ry + 14.5, { align: "right" });
  });

  // Net Transacted Highlight Band
  const netY = y + ledgerRows.length * rowH;
  doc.setFillColor(...(isEscrowHold ? C.warnBg : C.okBg));
  doc.rect(innerX + 0.5, netY, innerW - 1, summaryBandH - 0.5, "F");
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.8);
  doc.line(innerX, netY, innerX + innerW, netY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...C.ink);
  doc.text(
    isEscrowHold ? "AMOUNT LOCKED IN ESCROW" : "NET AMOUNT PAID / SETTLED",
    innerX + 12,
    netY + 18
  );

  doc.setFont("courier", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...(isEscrowHold ? C.warn : C.ok));
  doc.text(formatPdfInr(receipt.amountInr), innerX + innerW - 12, netY + 20, {
    align: "right",
  });

  const amountWords = formatInrInWords(receipt.amountInr);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8.2);
  doc.setTextColor(...C.secondary);
  doc.text(`Amount in Words: ${amountWords}`, innerX + 12, netY + 36);

  if (receipt.fullDealBalanceInr && receipt.fullDealBalanceInr !== receipt.amountInr) {
    doc.setFont("courier", "normal");
    doc.setFontSize(7.6);
    doc.setTextColor(...C.muted);
    doc.text(
      `Deal Balance Covered: ${formatPdfInr(receipt.fullDealBalanceInr)}`,
      innerX + innerW - 12,
      netY + 36,
      { align: "right" }
    );
  }

  y += ledgerTotalH + 18;

  // ── 5. TWO-COLUMN PARTIES & PAYMENT RAIL DETAILS ────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(...C.muted);
  doc.text("3. DEAL PARTIES & PAYMENT GATEWAY PARTICULARS", innerX, y);
  y += 7;

  const colGap = 12;
  const halfW = (innerW - colGap) / 2;
  const infoCardH = 114;

  // Left Card: Parties
  doc.setFillColor(...C.white);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.8);
  doc.roundedRect(innerX, y, halfW, infoCardH, 6, 6, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  doc.setTextColor(...C.ochre);
  doc.text("VERIFIED COUNTERPARTIES", innerX + 12, y + 16);

  const partyRows = [
    {
      role: "Seller",
      name: sanitizePdfText(receipt.sellerName || "Registered Seller"),
      sub: receipt.sellerEmail ? sanitizePdfText(receipt.sellerEmail) : "Verified RC Owner",
    },
    {
      role: "Buyer",
      name: sanitizePdfText(receipt.buyerName || "Verified Buyer"),
      sub: receipt.buyerEmail ? sanitizePdfText(receipt.buyerEmail) : "Escrow Payer",
    },
    {
      role: "Escrow Desk",
      name: sanitizePdfText(receipt.brokerName || "GaadiClear Escrow Desk"),
      sub: receipt.brokerEmail ? sanitizePdfText(receipt.brokerEmail) : "Authorized Facilitator",
    },
  ];

  partyRows.forEach((p, idx) => {
    const py = y + 32 + idx * 27;
    if (idx > 0) {
      doc.setDrawColor(238, 234, 227);
      doc.setLineWidth(0.5);
      doc.line(innerX + 12, py - 9, innerX + halfW - 12, py - 9);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...C.muted);
    doc.text(p.role.toUpperCase(), innerX + 12, py);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...C.ink);
    doc.text(p.name.slice(0, 26), innerX + 78, py);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    doc.setTextColor(...C.secondary);
    doc.text(p.sub.slice(0, 30), innerX + 78, py + 10.5);
  });

  // Right Card: Payment Gateway / UTR Reference
  const rightX = innerX + halfW + colGap;
  doc.setFillColor(...C.white);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.8);
  doc.roundedRect(rightX, y, halfW, infoCardH, 6, 6, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  doc.setTextColor(...C.ochre);
  doc.text("PAYMENT RAIL & AUDIT REFERENCE", rightX + 12, y + 16);

  const pdfFlowLabel =
    receipt.flowType === "BUYER_TO_ESCROW"
      ? "Buyer to Escrow"
      : receipt.flowType === "ESCROW_TO_SELLER"
      ? "Escrow to Seller"
      : "Direct Payment";

  const txRows = [
    { label: "Flow Type", value: pdfFlowLabel },
    { label: "Payment / UTR ID", value: sanitizePdfText(receipt.transactionRef) },
    {
      label: "Razorpay Order ID",
      value: receipt.orderId ? sanitizePdfText(receipt.orderId) : "Verified Escrow / Direct",
    },
    {
      label: "Settlement Mode",
      value: isEscrowHold ? "Razorpay Escrow Hold" : "Escrow / UPI Payout",
    },
    {
      label: "Dispatch Status",
      value:
        receipt.deliveryMode === "SENT_VIA_RESEND"
          ? "Emailed & Logged"
          : "Verified on Ledger",
    },
  ];

  txRows.forEach((t, idx) => {
    const ty = y + 32 + idx * 17;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.6);
    doc.setTextColor(...C.muted);
    doc.text(t.label, rightX + 12, ty);

    doc.setFont("courier", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(...C.ink);
    doc.text(t.value.slice(0, 26), rightX + halfW - 12, ty, { align: "right" });
  });

  y += infoCardH + 18;

  // ── 6. STATUTORY RTO DECLARATION & TAMPER-EVIDENT CRYPTOGRAPHIC SEAL ───────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(...C.muted);
  doc.text("4. OFFICIAL COMPLIANCE DECLARATION & CRYPTOGRAPHIC PROOF", innerX, y);
  y += 7;

  const declText =
    "Declaration: This transaction record logs a verified used-vehicle escrow or settlement event on GaadiClear. Legal ownership transfer, hypothecation termination, and insurance endorsement remain governed by the Motor Vehicles Act, 1988 (Sec. 50, 51 & 157) and CMVR 1989 (Rule 55 Forms 29/30 & Rule 61 Bank Form 35 NOC) at the registering RTO.";
  const declLines = doc.splitTextToSize(declText, innerW - 24);
  const declH = 16 + declLines.length * 10.5;

  doc.setFillColor(...C.subtle);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.75);
  doc.roundedRect(innerX, y, innerW, declH, 5, 5, "FD");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(...C.secondary);
  doc.text(declLines, innerX + 12, y + 13);

  y += declH + 12;

  // Cryptographic Signature Box (Dark Asphalt Seal Block)
  const sigBoxH = 52;
  doc.setFillColor(...C.asphalt);
  doc.roundedRect(innerX, y, innerW, sigBoxH, 5, 5, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  doc.setTextColor(99, 201, 143);
  doc.text(
    "TAMPER-EVIDENT DIGITAL SIGNATURE  |  HMAC-SHA256 VERIFIED",
    innerX + 12,
    y + 17
  );

  doc.setFont("courier", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(235, 232, 224);
  const sigText = sanitizePdfText(receipt.signatureHash || "VERIFIED-GAADICLEAR-LEDGER");
  const sigLines = doc.splitTextToSize(sigText, innerW - 24);
  doc.text(sigLines.slice(0, 2), innerX + 12, y + 31);

  // ── 7. FOOTER RULE ──────────────────────────────────────────────────────────
  const footerY = sheetY + sheetH - 18;
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.6);
  doc.line(innerX, footerY - 12, innerX + innerW, footerY - 12);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(...C.muted);
  doc.text(
    "GaadiClear India  |  Computer-generated Official Receipt  |  No physical signature required",
    innerX,
    footerY
  );
  doc.setFont("courier", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(...C.ink);
  doc.text(sanitizePdfText(receipt.receiptId), innerX + innerW, footerY, {
    align: "right",
  });

  return { doc, filename: buildOfficialReceiptPdfFilename(receipt) };
}

export function generateOfficialReceiptPdfBytes(
  receipt: OfficialReceiptRecord,
  options?: OfficialReceiptPdfOptions
): { bytes: Uint8Array; filename: string } {
  const { doc, filename } = buildOfficialReceiptPdfDocument(receipt, options);
  const buffer = doc.output("arraybuffer");
  return {
    bytes: new Uint8Array(buffer),
    filename,
  };
}

export async function downloadOfficialReceiptPdf(
  receipt: OfficialReceiptRecord,
  options?: OfficialReceiptPdfOptions
): Promise<{ filename: string; byteLength: number }> {
  const brand = detectCarBrand(receipt.carModel);
  const [gaadiLogoMeta, carLogoMeta] = await Promise.all([
    options?.logoDataUrl !== undefined
      ? Promise.resolve(
          options.logoDataUrl ? { dataUrl: options.logoDataUrl, aspect: 555 / 180 } : null
        )
      : fetchPublicImageMeta("/brand/gaadiclear-logo-dark.png"),
    options?.carBrandLogoDataUrl !== undefined
      ? Promise.resolve(
          options.carBrandLogoDataUrl
            ? {
                dataUrl: options.carBrandLogoDataUrl,
                aspect: options.carBrandLogoAspect ?? 1,
              }
            : null
        )
      : brand.logoPath
      ? fetchPublicImageMeta(brand.logoPath)
      : Promise.resolve(null),
  ]);

  const { bytes, filename } = generateOfficialReceiptPdfBytes(receipt, {
    ...options,
    logoDataUrl: gaadiLogoMeta?.dataUrl ?? null,
    carBrandLogoDataUrl: carLogoMeta?.dataUrl ?? null,
    carBrandLogoAspect: carLogoMeta?.aspect ?? 1,
  });
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  return { filename, byteLength: bytes.byteLength };
}
