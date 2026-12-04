import {
  formatReceiptInr,
  getFlowTypeMeta,
  OfficialReceiptRecord,
} from "@/lib/receipts/email-receipts";
import { formatIstTimestamp } from "@/lib/logs/case-logs";
import { formatIndianPlate } from "@/lib/ui/plain-labels";

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function getReceiptPaymentTypeLabel(flowType: OfficialReceiptRecord["flowType"]): string {
  switch (flowType) {
    case "BUYER_TO_ESCROW":
      return "Escrow Hold";
    case "ESCROW_TO_SELLER":
      return "Escrow Settlement to Seller";
    case "DIRECT_PAYMENT":
      return "Direct Verified Payout";
  }
}

export function generateReceiptPngDataUrl(receipt: OfficialReceiptRecord): string {
  const width = 1080;
  const height = 1520;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const meta = getFlowTypeMeta(receipt.flowType);
  const istTime = formatIstTimestamp(receipt.timestamp);
  const isSoldReceipt =
    Boolean(receipt.dealSold) ||
    receipt.flowType === "ESCROW_TO_SELLER" ||
    receipt.flowType === "DIRECT_PAYMENT";

  // Background (#000000 canvas + #121212 card)
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);

  drawRoundedRect(ctx, 48, 48, width - 96, height - 96, 28);
  ctx.fillStyle = "#121212";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#262626";
  ctx.stroke();

  // Top accent bar
  drawRoundedRect(ctx, 48, 48, width - 96, 12, 6);
  ctx.fillStyle = isSoldReceipt ? "#10B981" : meta.accentHex;
  ctx.fill();

  // Header
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 34px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText("GaadiClear", 92, 126);

  ctx.fillStyle = "#A3A3A3";
  ctx.font = "500 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText("Official Payment & Escrow Receipt", 92, 160);

  // Angled PAID / SOLD Rubber Stamp top-right
  ctx.save();
  ctx.translate(width - 210, 126);
  ctx.rotate(-0.08);
  const stampLabel = isSoldReceipt ? "PAID / SOLD" : "ESCROW PAID";
  drawRoundedRect(ctx, -124, -30, 248, 60, 10);
  ctx.fillStyle = isSoldReceipt ? "rgba(16, 185, 129, 0.14)" : "rgba(245, 158, 11, 0.14)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = isSoldReceipt ? "#10B981" : "#F59E0B";
  ctx.stroke();
  ctx.fillStyle = isSoldReceipt ? "#34D399" : "#FBBF24";
  ctx.font = "800 24px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText(stampLabel, 0, 9);
  ctx.restore();
  ctx.textAlign = "left";

  // Amount highlight box
  drawRoundedRect(ctx, 92, 200, width - 184, 152, 18);
  ctx.fillStyle = "#0A0A0A";
  ctx.fill();
  ctx.strokeStyle = "#262626";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#9CA3AF";
  ctx.font = "600 17px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(
    receipt.flowType === "BUYER_TO_ESCROW"
      ? "NET ESCROW HOLD PAID"
      : "NET AMOUNT PAID & SETTLED",
    124,
    244
  );

  ctx.fillStyle = isSoldReceipt ? "#34D399" : meta.accentHex;
  ctx.font = "700 54px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(formatReceiptInr(receipt.amountInr), 124, 310);

  ctx.fillStyle = "#A3A3A3";
  ctx.font = "500 19px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("Payment Type", width - 124, 248);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 24px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(getReceiptPaymentTypeLabel(receipt.flowType), width - 124, 294);
  ctx.textAlign = "left";

  // Financial Breakdown Strip (when available)
  const agreedPrice = receipt.agreedPriceInr ?? receipt.fullDealBalanceInr;
  const tokenPaid = receipt.tokenPaidInr ?? 0;
  const challanFines = receipt.challanFinesInr ?? 0;

  drawRoundedRect(ctx, 92, 374, width - 184, 96, 14);
  ctx.fillStyle = "#0D0D0F";
  ctx.fill();
  ctx.strokeStyle = "#242428";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const cols: Array<[string, string, string]> = [
    ["AGREED DEAL PRICE", formatReceiptInr(agreedPrice), "#FFFFFF"],
    ["TOKEN DEDUCTED", tokenPaid > 0 ? `-${formatReceiptInr(tokenPaid)}` : "₹0", "#E5E7EB"],
    ["CHALLAN DEDUCTED", challanFines > 0 ? `-${formatReceiptInr(challanFines)}` : "₹0", challanFines > 0 ? "#FBBF24" : "#E5E7EB"],
    ["NET PAID", formatReceiptInr(receipt.fullDealBalanceInr), "#34D399"],
  ];
  const colW = (width - 184) / 4;
  cols.forEach(([label, val, color], idx) => {
    const cx = 114 + idx * colW;
    ctx.fillStyle = "#8E8E93";
    ctx.font = "600 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(label, cx, 408);
    ctx.fillStyle = color;
    ctx.font = "700 22px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(val, cx, 444);
  });

  // Key-value rows
  const rows: Array<[string, string]> = [
    ["Receipt ID", receipt.receiptId],
    ["Razorpay Payment / Ref", receipt.transactionRef],
    ...(receipt.orderId ? [["Razorpay Order ID", receipt.orderId] as [string, string]] : []),
    ["Vehicle Number", formatIndianPlate(receipt.regNumber)],
    [
      "Vehicle Model",
      `${receipt.carModel}${receipt.chassisLast5 ? ` (Chassis …${receipt.chassisLast5})` : ""}`,
    ],
    ...(receipt.shareCode ? [["10-Char Share Code", receipt.shareCode] as [string, string]] : []),
    ["Seller", receipt.sellerName],
    ["Buyer", receipt.buyerName],
    ["Broker / Desk", receipt.brokerName || receipt.brokerEmail || "GaadiClear Escrow Desk"],
    ["Timestamp (IST)", istTime],
  ];

  let y = 524;
  for (const [label, value] of rows) {
    ctx.fillStyle = "#8E8E93";
    ctx.font = "500 19px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(label, 92, y);

    ctx.fillStyle = "#F5F5F5";
    ctx.font = "600 20px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "right";
    const truncated = value.length > 44 ? `${value.slice(0, 41)}...` : value;
    ctx.fillText(truncated, width - 92, y);
    ctx.textAlign = "left";

    ctx.beginPath();
    ctx.moveTo(92, y + 18);
    ctx.lineTo(width - 92, y + 18);
    ctx.strokeStyle = "#222222";
    ctx.lineWidth = 1;
    ctx.stroke();

    y += 54;
  }

  // Recipients box
  const recBoxY = Math.min(y + 12, height - 350);
  drawRoundedRect(ctx, 92, recBoxY, width - 184, 120, 14);
  ctx.fillStyle = "#0B0B0D";
  ctx.fill();
  ctx.strokeStyle = "#262626";
  ctx.stroke();

  ctx.fillStyle = "#9CA3AF";
  ctx.font = "600 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(
    receipt.deliveryMode === "SENT_VIA_RESEND"
      ? "EMAILED TO DEAL PARTIES (RESEND VERIFIED)"
      : "DEAL PARTY RECIPIENTS (PERMANENTLY LOGGED)",
    118,
    recBoxY + 34
  );

  const recipientLines =
    receipt.recipients.length > 0
      ? receipt.recipients.map((r) => `${r.role}: ${r.email}`)
      : ["Logged to GaadiClear Ledger · Visible to Broker, Buyer & Seller"];

  ctx.fillStyle = "#E5E7EB";
  ctx.font = "500 17px ui-monospace, SFMono-Regular, Menlo, monospace";
  recipientLines.slice(0, 3).forEach((line, idx) => {
    ctx.fillText(line.slice(0, 68), 118, recBoxY + 64 + idx * 22);
  });

  // SHA-256 HMAC signature box
  const sigBoxY = recBoxY + 136;
  drawRoundedRect(ctx, 92, sigBoxY, width - 184, 102, 14);
  ctx.fillStyle = "#08120E";
  ctx.fill();
  ctx.strokeStyle = "#10B98155";
  ctx.stroke();

  ctx.fillStyle = "#34D399";
  ctx.font = "600 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText("TAMPER-EVIDENT HMAC-SHA256 SIGNATURE", 118, sigBoxY + 32);

  ctx.fillStyle = "#D1FAE5";
  ctx.font = "500 16px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(receipt.signatureHash.slice(0, 48), 118, sigBoxY + 60);
  if (receipt.signatureHash.length > 48) {
    ctx.fillText(receipt.signatureHash.slice(48), 118, sigBoxY + 84);
  }

  // Footer
  ctx.fillStyle = "#737373";
  ctx.font = "500 17px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(
    "Verified via Vahan Car Kundli · RTO Rule 61 Protected · GaadiClear Escrow",
    width / 2,
    height - 76
  );

  return canvas.toDataURL("image/png");
}
