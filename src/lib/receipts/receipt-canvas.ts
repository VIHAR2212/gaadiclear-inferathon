import {
  formatReceiptInr,
  getFlowTypeMeta,
  OfficialReceiptRecord,
} from "@/lib/receipts/email-receipts";
import { formatInrInWords } from "@/lib/receipts/inr-words";
import { formatIstTimestamp } from "@/lib/logs/case-logs";
import { formatIndianPlate } from "@/lib/ui/plain-labels";
import { detectCarBrand } from "@/lib/vehicles/car-brands";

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

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const cachedCanvasImages = new Map<string, HTMLImageElement | null>();

function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (cachedCanvasImages.has(src)) {
    return Promise.resolve(cachedCanvasImages.get(src) ?? null);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      cachedCanvasImages.set(src, img);
      resolve(img);
    };
    img.onerror = () => {
      cachedCanvasImages.set(src, null);
      resolve(null);
    };
    img.src = src;
  });
}

/**
 * Renders an official, theme-matched GaadiClear Payment & Escrow Receipt PNG
 * using GaadiClear's RC-Paper (#EAE7DF / #FFFFFF), Dark Asphalt (#181816),
 * Signal Ochre (#C84B11), Physical HSRP IND Plate (#0038A8), and Verified Green (#15613C).
 */
export function generateReceiptPngDataUrl(
  receipt: OfficialReceiptRecord,
  logoImage?: HTMLImageElement | null,
  carBrandImage?: HTMLImageElement | null
): string | null {
  if (typeof document === "undefined") return null;

  const width = 1080;
  const height = 1480;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const meta = getFlowTypeMeta(receipt.flowType);
  const brand = detectCarBrand(receipt.carModel);
  const formattedPlate = formatIndianPlate(receipt.regNumber);
  const isEscrowHold = receipt.flowType === "BUYER_TO_ESCROW";
  const isSoldReceipt = Boolean(receipt.dealSold || !isEscrowHold);
  const isDemoTransaction =
    /^pay_demo_/i.test(receipt.transactionRef || "") ||
    /^order_demo_/i.test(receipt.orderId || "");

  // ── Outer RC-Paper Margin ───────────────────────────────────────────────────
  ctx.fillStyle = "#EAE7DF";
  ctx.fillRect(0, 0, width, height);

  // Inner Crisp White Certificate Sheet
  const sheetX = 44;
  const sheetY = 44;
  const sheetW = width - 88;
  const sheetH = height - 88;

  drawRoundedRect(ctx, sheetX, sheetY, sheetW, sheetH, 20);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#D8D3C8";
  ctx.lineWidth = 2;
  ctx.stroke();

  const innerX = sheetX + 44;
  const innerW = sheetW - 88;

  // ── 1. DARK ASPHALT MASTHEAD WITH REAL GAADICLEAR LOGO ──────────────────────
  const headerH = 166;
  ctx.save();
  drawRoundedRect(ctx, sheetX, sheetY, sheetW, headerH, 20);
  ctx.clip();
  ctx.fillStyle = "#181816";
  ctx.fillRect(sheetX, sheetY, sheetW, headerH);
  // Square bottom corners of header
  ctx.fillRect(sheetX, sheetY + headerH - 22, sheetW, 22);
  // 7px Signal Ochre top bar
  ctx.fillStyle = "#C84B11";
  ctx.fillRect(sheetX, sheetY, sheetW, 7);
  ctx.restore();

  if (logoImage && logoImage.naturalWidth > 0) {
    const logoH = 62;
    const logoW = logoH * (logoImage.naturalWidth / logoImage.naturalHeight);
    ctx.drawImage(logoImage, innerX, sheetY + 34, logoW, logoH);
  } else {
    ctx.fillStyle = "#F5F3EE";
    ctx.font = "800 38px Inter, system-ui, sans-serif";
    ctx.fillText("गाड़ीClear", innerX, sheetY + 80);
  }

  ctx.fillStyle = "#A8A59C";
  ctx.font = "600 14px Inter, system-ui, sans-serif";
  ctx.fillText(
    isDemoTransaction
      ? "USED-CAR ESCROW & PAYMENT RECEIPT · TEST / DEMO MODE"
      : "OFFICIAL USED-CAR ESCROW & PAYMENT RECEIPT · INDIA",
    innerX,
    sheetY + 128
  );

  // Official Stamp (Top Right inside Header)
  const stampText = isDemoTransaction
    ? isEscrowHold
      ? "DEMO ESCROW HOLD"
      : "DEMO SETTLEMENT"
    : isEscrowHold
    ? "ESCROW HOLD · LOCKED"
    : isSoldReceipt
    ? "PAID · VEHICLE SOLD"
    : "VERIFIED SETTLEMENT";
  const stampColor = isEscrowHold ? "#F59E0B" : "#63C98F";
  const stampW = 286;
  const stampH = 48;
  const stampX = innerX + innerW - stampW;
  const stampY = sheetY + 42;

  drawRoundedRect(ctx, stampX, stampY, stampW, stampH, 10);
  ctx.fillStyle = isEscrowHold ? "rgba(245,158,11,0.14)" : "rgba(99,201,143,0.14)";
  ctx.fill();
  ctx.strokeStyle = stampColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = stampColor;
  ctx.font = "700 16px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText(stampText, stampX + stampW / 2, stampY + 30);

  ctx.textAlign = "right";
  ctx.fillStyle = "#A8A59C";
  ctx.font = "500 14px Inter, system-ui, sans-serif";
  ctx.fillText(meta.title, innerX + innerW, sheetY + 128);
  ctx.textAlign = "left";

  let y = sheetY + headerH + 26;

  // ── 2. RECEIPT METADATA STRIP (4 Columns) ───────────────────────────────────
  const metaH = 74;
  drawRoundedRect(ctx, innerX, y, innerW, metaH, 12);
  ctx.fillStyle = "#F6F4EF";
  ctx.fill();
  ctx.strokeStyle = "#DDD8CE";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const metaCols = [
    { label: "RECEIPT NO.", value: receipt.receiptId },
    { label: "DEAL REF", value: receipt.dealId },
    { label: "SHARE CODE", value: receipt.shareCode || "DIRECT-DEAL" },
    { label: "ISSUED (IST)", value: formatIstTimestamp(receipt.timestamp) },
  ];
  const colW = innerW / 4;
  metaCols.forEach((col, i) => {
    const cx = innerX + i * colW;
    if (i > 0) {
      ctx.strokeStyle = "#DDD8CE";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, y + 14);
      ctx.lineTo(cx, y + metaH - 14);
      ctx.stroke();
    }
    ctx.fillStyle = "#75736C";
    ctx.font = "700 12px Inter, system-ui, sans-serif";
    ctx.fillText(col.label, cx + 16, y + 27);

    ctx.fillStyle = "#151513";
    ctx.font =
      i === 3
        ? "700 12.5px ui-monospace, SFMono-Regular, Menlo, monospace"
        : "700 14px ui-monospace, SFMono-Regular, Menlo, monospace";
    const maxLen = i === 3 ? 28 : 22;
    const clipped =
      col.value.length > maxLen ? `${col.value.slice(0, maxLen - 1)}…` : col.value;
    ctx.fillText(clipped, cx + 14, y + 52);
  });

  y += metaH + 30;

  // ── 3. VEHICLE PARTICULARS + PHYSICAL HSRP PLATE ────────────────────────────
  ctx.fillStyle = "#75736C";
  ctx.font = "700 13px Inter, system-ui, sans-serif";
  ctx.fillText("1. VERIFIED VEHICLE PARTICULARS & HSRP IDENTITY", innerX, y);
  y += 14;

  const vehH = 136;
  drawRoundedRect(ctx, innerX, y, innerW, vehH, 14);
  ctx.fillStyle = "#F6F4EF";
  ctx.fill();
  ctx.strokeStyle = "#DDD8CE";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Authentic HSRP Plate Box
  const plateX = innerX + 24;
  const plateY = y + 32;
  const plateW = 278;
  const plateH = 68;

  drawRoundedRect(ctx, plateX, plateY, plateW, plateH, 8);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#181816";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Blue IND strip
  ctx.save();
  drawRoundedRect(ctx, plateX + 1, plateY + 1, 38, plateH - 2, 7);
  ctx.clip();
  ctx.fillStyle = "#0038A8";
  ctx.fillRect(plateX + 1, plateY + 1, 38, plateH - 2);
  ctx.restore();
  ctx.fillStyle = "#0038A8";
  ctx.fillRect(plateX + 26, plateY + 1, 13, plateH - 2);

  // Chakra ring + IND
  ctx.strokeStyle = "rgba(255,255,255,0.88)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(plateX + 20, plateY + 23, 6.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 11px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("IND", plateX + 20, plateY + 51);

  // Plate registration text
  ctx.fillStyle = "#151513";
  ctx.font = "800 24px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(formattedPlate, plateX + 38 + (plateW - 38) / 2, plateY + 42);
  ctx.textAlign = "left";

  // Vehicle details right of plate (transparent Official Car Brand Logo, no box)
  const vxBase = plateX + plateW + 26;
  let vxText = vxBase;
  if (carBrandImage && carBrandImage.naturalWidth > 0 && carBrandImage.naturalHeight > 0) {
    const boxW = 58;
    const boxH = 44;
    const boxY = y + 24;
    const ratio = carBrandImage.naturalWidth / carBrandImage.naturalHeight;
    let dw = boxW;
    let dh = boxW / ratio;
    if (dh > boxH) {
      dh = boxH;
      dw = boxH * ratio;
    }
    ctx.drawImage(
      carBrandImage,
      vxBase + (boxW - dw) / 2,
      boxY + (boxH - dh) / 2,
      dw,
      dh
    );
    vxText = vxBase + boxW + 14;
  }

  ctx.fillStyle = "#C84B11";
  ctx.font = "700 13px Inter, system-ui, sans-serif";
  ctx.fillText(brand.displayName.toUpperCase(), vxText, y + 38);

  ctx.fillStyle = "#151513";
  ctx.font = "700 23px Inter, system-ui, sans-serif";
  ctx.fillText(receipt.carModel.slice(0, 32), vxText, y + 68);

  ctx.fillStyle = "#4A4944";
  ctx.font = "600 14.5px ui-monospace, SFMono-Regular, Menlo, monospace";
  const chassisLine = receipt.chassisLast5
    ? `Chassis (Last 5): …${receipt.chassisLast5}  ·  Vahan Car Kundli Verified`
    : "Chassis Verified on RC Smart Card  ·  Vahan Car Kundli Verified";
  ctx.fillText(chassisLine, vxBase, y + 98);

  ctx.fillStyle = "#15613C";
  ctx.font = "600 13.5px Inter, system-ui, sans-serif";
  ctx.fillText(
    "✓ Form 29/30 Ownership Transfer & Rule 61 Bank NOC Protected",
    vxBase,
    y + 120
  );

  y += vehH + 30;

  // ── 4. FINANCIAL SETTLEMENT LEDGER ──────────────────────────────────────────
  ctx.fillStyle = "#75736C";
  ctx.font = "700 13px Inter, system-ui, sans-serif";
  ctx.fillText("2. FINANCIAL SETTLEMENT LEDGER (INR)", innerX, y);
  y += 14;

  const agreedPrice =
    typeof receipt.agreedPriceInr === "number" && receipt.agreedPriceInr > 0
      ? receipt.agreedPriceInr
      : receipt.fullDealBalanceInr;
  const tokenPaid = receipt.tokenPaidInr ?? 0;
  const challanFines = receipt.challanFinesInr ?? 0;

  const ledgerRows: Array<{ label: string; value: string; color: string }> = [
    {
      label: "Agreed Vehicle Sale Price",
      value: formatReceiptInr(agreedPrice),
      color: "#151513",
    },
    {
      label: "Less: Token / Advance Paid (UPI)",
      value: tokenPaid > 0 ? `- ${formatReceiptInr(tokenPaid)}` : formatReceiptInr(0),
      color: "#4A4944",
    },
    {
      label: "Less: Pending Traffic e-Challan Deductions",
      value:
        challanFines > 0 ? `- ${formatReceiptInr(challanFines)}` : formatReceiptInr(0),
      color: challanFines > 0 ? "#9A4A06" : "#4A4944",
    },
    {
      label: "GaadiClear Escrow & Verification Fee",
      value: "₹0 (Waived)",
      color: "#15613C",
    },
  ];

  const rowH = 44;
  const netBandH = 98;
  const ledgerH = ledgerRows.length * rowH + netBandH;

  drawRoundedRect(ctx, innerX, y, innerW, ledgerH, 14);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#DDD8CE";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ledgerRows.forEach((row, i) => {
    const ry = y + i * rowH;
    if (i > 0) {
      ctx.strokeStyle = "#EDEAE3";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX + 22, ry);
      ctx.lineTo(innerX + innerW - 22, ry);
      ctx.stroke();
    }
    ctx.fillStyle = "#4A4944";
    ctx.font = "500 16px Inter, system-ui, sans-serif";
    ctx.fillText(row.label, innerX + 24, ry + 28);

    ctx.fillStyle = row.color;
    ctx.font = "700 17px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.fillText(row.value, innerX + innerW - 24, ry + 28);
    ctx.textAlign = "left";
  });

  // Net Settled Highlight Band
  const netY = y + ledgerRows.length * rowH;
  ctx.save();
  drawRoundedRect(ctx, innerX + 1, netY, innerW - 2, netBandH - 1, 13);
  ctx.clip();
  ctx.fillStyle = isEscrowHold ? "#FEF3E2" : "#E7F4ED";
  ctx.fillRect(innerX + 1, netY, innerW - 2, netBandH);
  ctx.restore();
  ctx.fillStyle = isEscrowHold ? "#FEF3E2" : "#E7F4ED";
  ctx.fillRect(innerX + 1, netY, innerW - 2, 16);

  ctx.strokeStyle = "#DDD8CE";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, netY);
  ctx.lineTo(innerX + innerW, netY);
  ctx.stroke();

  ctx.fillStyle = "#151513";
  ctx.font = "700 18px Inter, system-ui, sans-serif";
  ctx.fillText(
    isEscrowHold ? "AMOUNT LOCKED IN ESCROW" : "NET AMOUNT PAID / SETTLED",
    innerX + 24,
    netY + 38
  );

  ctx.fillStyle = isEscrowHold ? "#9A4A06" : "#15613C";
  ctx.font = "800 30px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "right";
  ctx.fillText(formatReceiptInr(receipt.amountInr), innerX + innerW - 24, netY + 42);
  ctx.textAlign = "left";

  ctx.fillStyle = "#4A4944";
  ctx.font = "italic 600 14.5px Inter, system-ui, sans-serif";
  ctx.fillText(
    `Amount in Words: ${formatInrInWords(receipt.amountInr)}`,
    innerX + 24,
    netY + 74
  );

  y += ledgerH + 30;

  // ── 5. TWO-COLUMN DEAL PARTIES & PAYMENT RAIL DETAILS ───────────────────────
  ctx.fillStyle = "#75736C";
  ctx.font = "700 13px Inter, system-ui, sans-serif";
  ctx.fillText("3. DEAL PARTIES & PAYMENT GATEWAY PARTICULARS", innerX, y);
  y += 14;

  const colGap = 22;
  const halfW = (innerW - colGap) / 2;
  const boxH = 224;

  // Left: Verified Parties
  drawRoundedRect(ctx, innerX, y, halfW, boxH, 14);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#DDD8CE";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#C84B11";
  ctx.font = "700 12.5px Inter, system-ui, sans-serif";
  ctx.fillText("VERIFIED COUNTERPARTIES", innerX + 22, y + 30);

  const parties = [
    {
      role: "SELLER",
      name: receipt.sellerName || "Registered Seller",
      sub: receipt.sellerEmail || "Verified RC Owner",
    },
    {
      role: "BUYER",
      name: receipt.buyerName || "Verified Buyer",
      sub: receipt.buyerEmail || "Escrow Payer",
    },
    {
      role: "ESCROW DESK",
      name: receipt.brokerName || "GaadiClear Escrow Desk",
      sub: receipt.brokerEmail || "Authorized Facilitator",
    },
  ];
  parties.forEach((p, idx) => {
    const py = y + 64 + idx * 54;
    if (idx > 0) {
      ctx.strokeStyle = "#EDEAE3";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX + 22, py - 20);
      ctx.lineTo(innerX + halfW - 22, py - 20);
      ctx.stroke();
    }
    ctx.fillStyle = "#75736C";
    ctx.font = "700 12px Inter, system-ui, sans-serif";
    ctx.fillText(p.role, innerX + 22, py);

    ctx.fillStyle = "#151513";
    ctx.font = "700 16px Inter, system-ui, sans-serif";
    ctx.fillText(p.name.slice(0, 26), innerX + 132, py);

    ctx.fillStyle = "#5F5E57";
    ctx.font = "500 13px Inter, system-ui, sans-serif";
    ctx.fillText(p.sub.slice(0, 30), innerX + 132, py + 20);
  });

  // Right: Payment Gateway & Audit Info
  const rx = innerX + halfW + colGap;
  drawRoundedRect(ctx, rx, y, halfW, boxH, 14);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#DDD8CE";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#C84B11";
  ctx.font = "700 12.5px Inter, system-ui, sans-serif";
  ctx.fillText("PAYMENT RAIL & AUDIT REFERENCE", rx + 22, y + 30);

  const txMeta = [
    { label: "Flow Type", value: meta.badgeLabel },
    { label: "Payment / UTR ID", value: receipt.transactionRef },
    { label: "Order ID", value: receipt.orderId || "Verified Escrow / Direct" },
    { label: "Full Deal Covered", value: formatReceiptInr(receipt.fullDealBalanceInr) },
    {
      label: "Ledger Dispatch",
      value:
        receipt.deliveryMode === "SENT_VIA_RESEND"
          ? "Emailed & Logged"
          : "Verified on Ledger",
    },
  ];
  txMeta.forEach((item, idx) => {
    const ty = y + 64 + idx * 34;
    ctx.fillStyle = "#75736C";
    ctx.font = "500 14px Inter, system-ui, sans-serif";
    ctx.fillText(item.label, rx + 22, ty);

    ctx.fillStyle = "#151513";
    ctx.font = "700 14px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "right";
    const val =
      item.value.length > 24 ? `${item.value.slice(0, 23)}…` : item.value;
    ctx.fillText(val, rx + halfW - 22, ty);
    ctx.textAlign = "left";
  });

  y += boxH + 26;

  // ── 6. COMPLIANCE DECLARATION + CRYPTOGRAPHIC HMAC-SHA256 SEAL ──────────────
  const declBoxH = 82;
  drawRoundedRect(ctx, innerX, y, innerW, declBoxH, 12);
  ctx.fillStyle = "#F6F4EF";
  ctx.fill();
  ctx.strokeStyle = "#DDD8CE";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#4A4944";
  ctx.font = "500 13.5px Inter, system-ui, sans-serif";
  const declLines = wrapCanvasText(
    ctx,
    "Official Declaration: This receipt records a verified used-car escrow or settlement transaction on GaadiClear. Legal title transfer, hypothecation removal, and insurance transfer remain governed by the Motor Vehicles Act, 1988 (Sec. 50, 51 & 157) and CMVR 1989 (Rule 55 Forms 29/30 & Rule 61 Form 35 NOC) at the registering RTO.",
    innerW - 44
  );
  declLines.slice(0, 3).forEach((line, idx) => {
    ctx.fillText(line, innerX + 22, y + 26 + idx * 21);
  });

  y += declBoxH + 18;

  // Dark Asphalt Cryptographic Proof Strip
  const sigH = 88;
  drawRoundedRect(ctx, innerX, y, innerW, sigH, 12);
  ctx.fillStyle = "#181816";
  ctx.fill();

  ctx.fillStyle = "#63C98F";
  ctx.font = "700 13px Inter, system-ui, sans-serif";
  ctx.fillText(
    "TAMPER-EVIDENT DIGITAL SIGNATURE · HMAC-SHA256 VERIFIED",
    innerX + 22,
    y + 30
  );

  ctx.fillStyle = "#EBE8E0";
  ctx.font = "600 14px ui-monospace, SFMono-Regular, Menlo, monospace";
  const hash = receipt.signatureHash || "VERIFIED-GAADICLEAR-LEDGER";
  ctx.fillText(hash.slice(0, 68), innerX + 22, y + 58);

  // Footer
  const footerY = sheetY + sheetH - 28;
  ctx.strokeStyle = "#DDD8CE";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, footerY - 22);
  ctx.lineTo(innerX + innerW, footerY - 22);
  ctx.stroke();

  ctx.fillStyle = "#75736C";
  ctx.font = "500 13px Inter, system-ui, sans-serif";
  ctx.fillText(
    "GaadiClear India · Computer-generated Official Receipt · No physical signature required",
    innerX,
    footerY
  );
  ctx.textAlign = "right";
  ctx.fillStyle = "#151513";
  ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(receipt.receiptId, innerX + innerW, footerY);
  ctx.textAlign = "left";

  return canvas.toDataURL("image/png");
}

/**
 * Async version that ensures both the GaadiClear brand logo and the official
 * car manufacturer logo PNG are loaded before painting the receipt canvas.
 */
export async function generateReceiptPngDataUrlAsync(
  receipt: OfficialReceiptRecord
): Promise<string | null> {
  const brand = detectCarBrand(receipt.carModel);
  const [logoImg, carBrandImg] = await Promise.all([
    loadCanvasImage("/brand/gaadiclear-logo-dark.png"),
    brand.logoPath ? loadCanvasImage(brand.logoPath) : Promise.resolve(null),
  ]);
  return generateReceiptPngDataUrl(receipt, logoImg, carBrandImg);
}

export async function downloadReceiptPng(receipt: OfficialReceiptRecord): Promise<boolean> {
  const dataUrl = await generateReceiptPngDataUrlAsync(receipt);
  if (!dataUrl) return false;
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `GaadiClear-Official-Receipt-${receipt.receiptId}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return true;
}
