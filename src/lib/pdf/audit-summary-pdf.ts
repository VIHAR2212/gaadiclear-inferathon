import { jsPDF } from "jspdf";
import { DealAnalysisResult, IncomingArtifact } from "@/types/deal";
import { evaluateEscrowEligibility } from "@/lib/rules/rto-engine";
import { buildThreeMandatoryChecks } from "@/lib/ui/plain-labels";
import {
  formatOwnerOrdinal,
  resolveOwnershipHistory,
} from "@/lib/rto/ownership-history";

export interface PdfAuditReceiptInput {
  receipt_id: string;
  action: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW";
  approved_at: string;
  hash_algorithm: string;
  snapshot_hash: string;
  net_payable_inr: number;
}

export interface PdfEscrowFundingInput {
  paymentId: string;
  orderId: string;
  verifiedAt: string;
  mockMode: boolean;
}

export interface AuditSummaryPdfOptions {
  analysis: DealAnalysisResult;
  artifacts: readonly IncomingArtifact[];
  escrowFunding?: PdfEscrowFundingInput | null;
  whatsappReceipt?: PdfAuditReceiptInput | null;
  payoutReceipt?: PdfAuditReceiptInput | null;
  generatedAt?: Date;
}

export interface AuditSummaryReportData {
  filename: string;
  dealId: string;
  generatedAtLabel: string;
  vehicleModel: string;
  registrationNumber: string;
  chassisLast5: string;
  matchConfidencePercent: number;
  payoutUnlocked: boolean;
  payoutStatusLabel: string;
  lockReason: string | null;
  agreedPriceLabel: string;
  tokenPaidLabel: string;
  upiReference: string;
  deductionsLabel: string;
  netPayableLabel: string;
  hypothecationSummary: string;
  ownershipSummary: string;
  unpaidChallanCount: number;
  checks: Array<{
    title: string;
    stateLabel: string;
    state: "passed" | "warning" | "blocked";
    explanation: string;
  }>;
  documents: Array<{
    index: number;
    label: string;
    sender: string;
    format: string;
    modelUsed: string;
    excerpt: string;
  }>;
  redactedPii: string[];
  guardrailStatusLabel: string;
  outgoingMessageText: string;
  escrowFundingLine: string | null;
  receiptLines: Array<{
    label: string;
    receiptId: string;
    hashPreview: string;
    approvedAt: string;
  }>;
}

export function formatPdfInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `INR ${safe.toLocaleString("en-IN")}`;
}

/**
 * Standard PDF Helvetica supports WinAnsi (Latin-1) glyphs cleanly.
 * Replace Rupee symbols and normalize curly typography/non-Latin scripts safely
 * so the rendered PDF never displays garbled boxes in Adobe Acrobat, Preview, or Chrome.
 */
export function sanitizePdfText(value: string): string {
  const replaced = value
    .replace(/₹/g, "INR ")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, "-")
    .replace(/·/g, " | ")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim();

  // Keep printable ASCII + basic Latin-1; if a string is predominantly Devanagari/non-Latin,
  // retain ASCII portion or show a clear transliteration note.
  const asciiCleaned = replaced.replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim();
  if (asciiCleaned.length > 0) {
    return asciiCleaned;
  }
  return "[Localized regional script message verified in app]";
}

function formatSender(sender: IncomingArtifact["sender"]): string {
  if (sender === "buyer") return "Buyer";
  if (sender === "seller") return "Seller";
  return "Third-party";
}

function formatArtifactType(format: IncomingArtifact["format"]): string {
  switch (format) {
    case "photo_ocr":
      return "Photo / RC Scan";
    case "pdf_doc":
      return "PDF Document";
    case "upi_screenshot":
      return "UPI Receipt";
    case "voice_note":
      return "Voice Note";
    default:
      return "WhatsApp Text";
  }
}

export function buildAuditSummaryReportData(
  options: AuditSummaryPdfOptions
): AuditSummaryReportData {
  const { analysis, artifacts, escrowFunding, whatsappReceipt, payoutReceipt } = options;
  const generatedAt = options.generatedAt ?? new Date();
  const eligibility = evaluateEscrowEligibility(analysis);
  const canPay = analysis.escrow_calculation.payout_unlocked && eligibility.eligible;
  const checks = buildThreeMandatoryChecks(analysis, "en");

  const unpaidChallans = analysis.extracted_records.pending_echallans.filter(
    (c) => c.status === "UNPAID"
  );

  const hyp = analysis.extracted_records.hypothecation;
  const hypothecationSummary = hyp.active_on_rc
    ? hyp.form_35_noc_verified
      ? `${hyp.financier || "Bank"} loan closed (Form 35 NOC verified)`
      : `${hyp.financier || "Bank"} loan ACTIVE - Form 35 NOC missing`
    : "No active hypothecation on RC";

  const receiptLines: AuditSummaryReportData["receiptLines"] = [];
  if (whatsappReceipt) {
    receiptLines.push({
      label: "WhatsApp Reply Approval",
      receiptId: whatsappReceipt.receipt_id,
      hashPreview: `${whatsappReceipt.hash_algorithm}: ${whatsappReceipt.snapshot_hash.slice(0, 24)}...`,
      approvedAt: whatsappReceipt.approved_at,
    });
  }
  if (payoutReceipt) {
    receiptLines.push({
      label: `Escrow Payout Approval (${formatPdfInr(payoutReceipt.net_payable_inr)})`,
      receiptId: payoutReceipt.receipt_id,
      hashPreview: `${payoutReceipt.hash_algorithm}: ${payoutReceipt.snapshot_hash.slice(0, 24)}...`,
      approvedAt: payoutReceipt.approved_at,
    });
  }

  const safeFileDealId = analysis.deal_id.replace(/[^a-zA-Z0-9_-]/g, "");

  const ownership = resolveOwnershipHistory(
    analysis.vehicle_match.registration_number,
    analysis.extracted_records.hypothecation
  );
  const prevText =
    ownership.previousOwnersCount === 0
      ? "0 previous owners"
      : ownership.previousOwnersCount === 1
      ? "1 previous owner"
      : `${ownership.previousOwnersCount} previous owners`;
  const ownershipSummary = sanitizePdfText(
    `${formatOwnerOrdinal(ownership.currentOwnerSerial)} Owner (${prevText}) | ${ownership.rtoOffice}`
  );

  return {
    filename: `${safeFileDealId || "gaadiclear"}-audit-summary.pdf`,
    dealId: analysis.deal_id,
    generatedAtLabel: generatedAt.toISOString().replace("T", " ").slice(0, 19) + " UTC",
    vehicleModel: sanitizePdfText(analysis.vehicle_match.model_name),
    registrationNumber: sanitizePdfText(analysis.vehicle_match.registration_number),
    chassisLast5: sanitizePdfText(analysis.vehicle_match.chassis_last_5),
    matchConfidencePercent: Math.round(analysis.vehicle_match.match_confidence * 100),
    payoutUnlocked: canPay,
    payoutStatusLabel: canPay ? "SAFE TO PAY - UNLOCKED" : "PAYMENT LOCKED - HOLD",
    lockReason: canPay ? null : sanitizePdfText(eligibility.lockReason || "Mandatory checks incomplete."),
    agreedPriceLabel: formatPdfInr(analysis.extracted_records.agreed_price_inr),
    tokenPaidLabel: formatPdfInr(analysis.extracted_records.token_paid_upi_inr),
    upiReference: sanitizePdfText(`UTR ${analysis.extracted_records.upi_utr}`),
    deductionsLabel: formatPdfInr(analysis.escrow_calculation.deductions_inr),
    netPayableLabel: formatPdfInr(analysis.escrow_calculation.net_payable_on_clearance_inr),
    hypothecationSummary: sanitizePdfText(hypothecationSummary),
    ownershipSummary,
    unpaidChallanCount: unpaidChallans.length,
    checks: checks.map((c) => ({
      title: sanitizePdfText(c.title).replace(/^\d+\.\s*/, ""),
      state: c.state,
      stateLabel: c.state === "passed" ? "OK" : c.state === "warning" ? "CHECK" : "BLOCKED",
      explanation: sanitizePdfText(c.explanation),
    })),
    documents: artifacts.map((art, idx) => ({
      index: idx + 1,
      label: sanitizePdfText(art.label),
      sender: formatSender(art.sender),
      format: formatArtifactType(art.format),
      modelUsed: sanitizePdfText(art.sieModelUsed),
      excerpt: sanitizePdfText(art.rawContent).slice(0, 180),
    })),
    redactedPii: analysis.extracted_records.pii_redacted_fields.map(sanitizePdfText),
    guardrailStatusLabel: analysis.outgoing_message.guardrail_passed
      ? analysis.outgoing_message.blocked_original_draft
        ? "Unsafe draft blocked & rewritten safely"
        : "Safety check passed"
      : "Blocked by safety guardrail",
    outgoingMessageText: sanitizePdfText(analysis.outgoing_message.text),
    escrowFundingLine: escrowFunding
      ? sanitizePdfText(
          `Funded in Escrow | Payment ID: ${escrowFunding.paymentId} | Order ID: ${escrowFunding.orderId} | Verified: ${escrowFunding.verifiedAt}`
        )
      : null,
    receiptLines,
  };
}

export function buildAuditSummaryPdfDocument(options: AuditSummaryPdfOptions): {
  doc: jsPDF;
  report: AuditSummaryReportData;
} {
  const report = buildAuditSummaryReportData(options);
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: false });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 54;

  // Kagaz & Ink editorial palette
  const COLORS = {
    emerald: [14, 90, 71] as [number, number, number],
    positive: [19, 111, 72] as [number, number, number],
    warning: [161, 75, 8] as [number, number, number],
    danger: [180, 35, 24] as [number, number, number],
    ink: [23, 25, 28] as [number, number, number],
    secondary: [74, 82, 90] as [number, number, number],
    muted: [110, 117, 125] as [number, number, number],
    paperTint: [247, 245, 240] as [number, number, number],
    subtleTint: [241, 238, 231] as [number, number, number],
    border: [227, 223, 214] as [number, number, number],
  };

  let y = 0;

  const drawPageAccent = () => {
    doc.setFillColor(...COLORS.emerald);
    doc.rect(0, 0, pageWidth, 5, "F");
  };

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > bottomLimit) {
      doc.addPage();
      drawPageAccent();
      y = 40;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(34);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...COLORS.ink);
    doc.text(title, margin, y);
    y += 6;
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.75);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
  };

  // Top edge rule
  drawPageAccent();

  // Masthead
  y = 38;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...COLORS.ink);
  doc.text("GaadiClear", margin, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.muted);
  doc.text("VERIFIED VEHICLE DOCUMENTATION & ESCROW AUDIT SUMMARY", margin, y + 13);

  doc.setFont("courier", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.ink);
  doc.text(`Deal ID: ${report.dealId}`, pageWidth - margin, y, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.muted);
  doc.text(`Generated: ${report.generatedAtLabel}`, pageWidth - margin, y + 12, { align: "right" });

  y += 26;
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.75);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  // Vehicle Identity & Clearance Banner
  const summaryBoxHeight = report.lockReason ? 94 : 76;
  doc.setFillColor(...COLORS.paperTint);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.8);
  doc.roundedRect(margin, y, contentWidth, summaryBoxHeight, 5, 5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...COLORS.ink);
  doc.text(report.vehicleModel, margin + 14, y + 22);

  doc.setFont("courier", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.secondary);
  doc.text(
    `${report.registrationNumber}  |  Chassis ...${report.chassisLast5}  |  ${report.matchConfidencePercent}% Match`,
    margin + 14,
    y + 39
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.muted);
  doc.text(`Ownership: ${report.ownershipSummary}`, margin + 14, y + 54);
  doc.text(`Hypothecation: ${report.hypothecationSummary}`, margin + 14, y + 66);

  const statusColor = report.payoutUnlocked ? COLORS.positive : COLORS.danger;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...statusColor);
  doc.text(report.payoutStatusLabel, pageWidth - margin - 14, y + 23, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...(report.payoutUnlocked ? COLORS.emerald : COLORS.ink));
  doc.text(report.netPayableLabel, pageWidth - margin - 14, y + 41, { align: "right" });

  if (report.lockReason) {
    const lockLines = doc.splitTextToSize(`Hold Reason: ${report.lockReason}`, contentWidth - 28);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.danger);
    doc.text(lockLines[0] || "", margin + 14, y + 83);
  }

  y += summaryBoxHeight + 22;

  // Section 1: Financial Ledger
  drawSectionHeading("1. Escrow & Payment Ledger");

  const colW = contentWidth / 4;
  const ledgerCols = [
    { label: "Agreed Car Price", value: report.agreedPriceLabel, sub: "Seller quote", accent: false },
    { label: "Token Paid (UPI)", value: report.tokenPaidLabel, sub: report.upiReference.slice(0, 26), accent: false },
    {
      label: "Traffic Fines",
      value: report.deductionsLabel,
      sub: `${report.unpaidChallanCount} unpaid challan(s)`,
      accent: false,
    },
    {
      label: "Net Payable",
      value: report.netPayableLabel,
      sub: report.payoutUnlocked ? "Cleared for payout" : "Held in escrow",
      accent: report.payoutUnlocked,
    },
  ];

  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.7);
  doc.roundedRect(margin, y, contentWidth, 56, 4, 4, "S");

  ledgerCols.forEach((col, i) => {
    const x = margin + i * colW;
    if (i > 0) {
      doc.setDrawColor(...COLORS.border);
      doc.line(x, y + 8, x, y + 48);
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text(col.label, x + 10, y + 16);

    doc.setFont("courier", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...(col.accent ? COLORS.emerald : COLORS.ink));
    doc.text(col.value, x + 10, y + 33);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.secondary);
    doc.text(col.sub, x + 10, y + 46);
  });

  y += 74;

  // Section 2: 3 Mandatory RTO & Safety Checks
  drawSectionHeading("2. Mandatory RTO & Escrow Verification Checks");

  report.checks.forEach((check, idx) => {
    const explLines = doc.splitTextToSize(check.explanation, contentWidth - 92);
    const rowHeight = Math.max(28, 16 + explLines.length * 11);
    ensureSpace(rowHeight + 8);

    const toneColor =
      check.state === "passed"
        ? COLORS.positive
        : check.state === "warning"
        ? COLORS.warning
        : COLORS.danger;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.ink);
    doc.text(`${idx + 1}. ${check.title}`, margin, y);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...toneColor);
    doc.text(check.stateLabel, pageWidth - margin, y, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.secondary);
    doc.text(explLines, margin + 12, y + 12);

    y += rowHeight;
    if (idx < report.checks.length - 1) {
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.5);
      doc.line(margin, y - 4, pageWidth - margin, y - 4);
      y += 6;
    }
  });

  y += 14;

  // Section 3: Verified Vehicle Documentation & Submitted Artifacts
  drawSectionHeading(`3. Verified Vehicle Documentation (${report.documents.length} item${report.documents.length === 1 ? "" : "s"})`);

  report.documents.forEach((item, idx) => {
    const excerptLines = doc.splitTextToSize(item.excerpt, contentWidth - 18);
    const blockHeight = 24 + excerptLines.length * 10.5;
    ensureSpace(blockHeight + 8);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.ink);
    doc.text(`${item.index}. ${item.label}`, margin, y);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text(`${item.sender} | ${item.format}`, pageWidth - margin, y, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.secondary);
    doc.text(excerptLines, margin + 12, y + 12);

    y += blockHeight;
    if (idx < report.documents.length - 1) {
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.45);
      doc.line(margin, y - 4, pageWidth - margin, y - 4);
      y += 5;
    }
  });

  y += 14;

  // Section 4: Privacy Redaction & Safe Outgoing Message
  drawSectionHeading("4. Privacy Redaction & Guardrailed Seller Message");
  ensureSpace(72);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.secondary);
  const piiText =
    report.redactedPii.length > 0
      ? `Redacted PII Fields: ${report.redactedPii.join(" | ")}`
      : "Redacted PII Fields: None detected in artifacts";
  const piiLines = doc.splitTextToSize(piiText, contentWidth);
  doc.text(piiLines, margin, y);
  y += piiLines.length * 11 + 6;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.emerald);
  doc.text(`Guardrail Status: ${report.guardrailStatusLabel}`, margin, y);
  y += 13;

  const msgLines = doc.splitTextToSize(report.outgoingMessageText, contentWidth - 20);
  const msgBoxHeight = Math.max(28, msgLines.length * 11 + 14);
  ensureSpace(msgBoxHeight + 12);
  doc.setFillColor(...COLORS.subtleTint);
  doc.setDrawColor(...COLORS.border);
  doc.roundedRect(margin, y, contentWidth, msgBoxHeight, 4, 4, "FD");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.ink);
  doc.text(msgLines, margin + 10, y + 13);
  y += msgBoxHeight + 18;

  // Section 5: Audit Receipts & Escrow Funding (if recorded)
  if (report.escrowFundingLine || report.receiptLines.length > 0) {
    drawSectionHeading("5. Cryptographic Audit Trail & Escrow Funding");

    if (report.escrowFundingLine) {
      const fLines = doc.splitTextToSize(report.escrowFundingLine, contentWidth);
      ensureSpace(fLines.length * 11 + 10);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(...COLORS.positive);
      doc.text(fLines, margin, y);
      y += fLines.length * 11 + 8;
    }

    report.receiptLines.forEach((rec) => {
      ensureSpace(30);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(...COLORS.ink);
      doc.text(`${rec.label} - ${rec.receiptId}`, margin, y);
      doc.setFont("courier", "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(...COLORS.muted);
      doc.text(`${rec.hashPreview} | ${rec.approvedAt}`, margin, y + 11);
      y += 24;
    });
  }

  // Page Footers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.6);
    doc.line(margin, pageHeight - 36, pageWidth - margin, pageHeight - 36);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.muted);
    doc.text(
      `GaadiClear Verified RTO & Escrow Audit Summary  |  ${report.dealId}`,
      margin,
      pageHeight - 23
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 23, {
      align: "right",
    });
  }

  return { doc, report };
}

export function generateAuditSummaryPdfBytes(options: AuditSummaryPdfOptions): {
  bytes: Uint8Array;
  filename: string;
  report: AuditSummaryReportData;
} {
  const { doc, report } = buildAuditSummaryPdfDocument(options);
  const arrayBuffer = doc.output("arraybuffer");
  return {
    bytes: new Uint8Array(arrayBuffer),
    filename: report.filename,
    report,
  };
}

export function downloadAuditSummaryPdf(options: AuditSummaryPdfOptions): {
  filename: string;
  byteLength: number;
} {
  const { bytes, filename } = generateAuditSummaryPdfBytes(options);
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
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { filename, byteLength: bytes.byteLength };
}
