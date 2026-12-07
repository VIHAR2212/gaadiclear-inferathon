import path from "path";
import fs from "fs";
import PptxGenJS from "pptxgenjs";
import QRCode from "qrcode";
import { buildUpiPaymentUri } from "../src/lib/escrow/upi-qr";

const ROOT = process.cwd();
const LOGO_LIGHT = path.join(ROOT, "public/brand/gaadiclear-logo-light.png");
const LOGO_DARK = path.join(ROOT, "public/brand/gaadiclear-logo-dark.png");
const CAR_LOGOS_DIR = path.join(ROOT, "public/car-logos");
const OUTPUT_PPTX = path.join(ROOT, "public/GaadiClear-Pitch-Deck.pptx");

// Exact GaadiClear Design Tokens (matching src/app/globals.css)
const LIGHT = {
  canvas: "EAE7DF",
  surface: "FFFFFF",
  subtle: "EFEDE7",
  strip: "F6F4EF",
  border: "DCD8CE",
  borderStrong: "C5C0B3",
  ink: "141413",
  secondary: "5C5A54",
  muted: "75726A",
  accent: "C84B11",
  accentSoft: "FDF0E9",
  accentBorder: "F2C3AA",
  okInk: "15613C",
  okBg: "EBF5EE",
  warnInk: "9A4A06",
  warnBg: "FEF3C7",
  dangerInk: "B42318",
  dangerBg: "FEE4E2",
  hsrpBlue: "0038A8",
  anchorBg: "181816",
  anchorInk: "F5F4F0",
  anchorMuted: "A3A096",
};

const DARK = {
  canvas: "0E0E0D",
  surface: "1B1B19",
  subtle: "232320",
  strip: "121211",
  border: "2C2B27",
  borderStrong: "43413B",
  ink: "F3F2EE",
  secondary: "B4B2AA",
  muted: "8C8A82",
  accent: "F0783E",
  accentSoft: "2C1B12",
  accentBorder: "5E321B",
  okInk: "63C98F",
  okBg: "14241B",
  warnInk: "F2B041",
  warnBg: "291F0F",
  dangerInk: "F2746B",
  dangerBg: "2B1514",
  hsrpBlue: "1D4ED8",
  anchorBg: "23221F",
  anchorInk: "F3F2EE",
  anchorMuted: "A3A096",
};

const FONT_SANS = "Plus Jakarta Sans";
const FONT_MONO = "IBM Plex Mono";
const TOTAL_SLIDES = 10;

// Logo natural aspect ratio is 555 / 180 = 3.0833
const LOGO_ASPECT = 555 / 180;

type ThemeTokens = typeof LIGHT;

function getTheme(dark: boolean): ThemeTokens {
  return dark ? DARK : LIGHT;
}

function addContainedPng(
  slide: PptxGenJS.Slide,
  imgPath: string,
  box: { x: number; y: number; w: number; h: number }
) {
  if (!fs.existsSync(imgPath)) return;
  const buf = fs.readFileSync(imgPath);
  const pxW = buf.readUInt32BE(16);
  const pxH = buf.readUInt32BE(20);
  const ratio = pxW > 0 && pxH > 0 ? pxW / pxH : 1;
  let drawW = box.w;
  let drawH = drawW / ratio;
  if (drawH > box.h) {
    drawH = box.h;
    drawW = drawH * ratio;
  }
  const drawX = box.x + (box.w - drawW) / 2;
  const drawY = box.y + (box.h - drawH) / 2;
  slide.addImage({
    path: imgPath,
    x: drawX,
    y: drawY,
    w: drawW,
    h: drawH,
  });
}

function addSlideChrome(
  slide: PptxGenJS.Slide,
  opts: { dark: boolean; pageNum: number; kicker: string; headline?: string; subtitle?: string }
) {
  const t = getTheme(opts.dark);
  slide.background = { color: t.canvas };

  // Subtle top accent hairline (2pt) on dark slides for instrument-cluster feel
  if (opts.dark) {
    slide.addShape("rect", {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.045,
      fill: { color: t.accent },
      line: { color: t.accent, width: 0 },
    });
  }

  // Top-left kicker with Signal Ochre rule
  slide.addShape("rect", {
    x: 0.65,
    y: 0.44,
    w: 0.36,
    h: 0.04,
    fill: { color: t.accent },
    line: { color: t.accent, width: 0 },
  });
  slide.addText(opts.kicker.toUpperCase(), {
    x: 1.12,
    y: 0.32,
    w: 6.5,
    h: 0.28,
    fontFace: FONT_MONO,
    fontSize: 9.5,
    bold: true,
    color: t.accent,
    charSpacing: 1.8,
  });

  // Top-right crisp GaadiClear logo
  const logoH = 0.38;
  const logoW = logoH * LOGO_ASPECT;
  slide.addImage({
    path: opts.dark ? LOGO_DARK : LOGO_LIGHT,
    x: 13.333 - 0.65 - logoW,
    y: 0.3,
    w: logoW,
    h: logoH,
  });

  if (opts.headline) {
    slide.addText(opts.headline, {
      x: 0.65,
      y: 0.72,
      w: 11.8,
      h: 0.62,
      fontFace: FONT_SANS,
      fontSize: 25,
      bold: true,
      color: t.ink,
    });
  }

  if (opts.subtitle) {
    slide.addText(opts.subtitle, {
      x: 0.65,
      y: 1.32,
      w: 11.6,
      h: 0.36,
      fontFace: FONT_SANS,
      fontSize: 12.5,
      color: t.secondary,
    });
  }

  // Bottom hairline divider + clean unboxed footer
  slide.addShape("line", {
    x: 0.65,
    y: 6.96,
    w: 12.033,
    h: 0,
    line: { color: t.border, width: 0.75 },
  });

  slide.addText("GaadiClear  ·  Used-Car RTO Verification & Escrow Agent  ·  Infer-a-Thon Track 1", {
    x: 0.65,
    y: 7.04,
    w: 9.5,
    h: 0.28,
    fontFace: FONT_SANS,
    fontSize: 9,
    color: t.muted,
  });

  slide.addText(`${String(opts.pageNum).padStart(2, "0")} / ${TOTAL_SLIDES}`, {
    x: 11.4,
    y: 7.04,
    w: 1.28,
    h: 0.28,
    align: "right",
    fontFace: FONT_MONO,
    fontSize: 9.5,
    bold: true,
    color: t.muted,
  });
}

function addHsrpPlate(
  slide: PptxGenJS.Slide,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    dark: boolean;
    plateText: string;
    rightLabel?: string;
    rightTone?: "ok" | "danger" | "warn" | "accent";
    fontSize?: number;
  }
) {
  const t = getTheme(opts.dark);
  const stripW = Math.max(0.46, opts.h * 0.68);
  const rightW = opts.rightLabel ? Math.min(1.55, opts.w * 0.28) : 0;

  // Outer plate frame
  slide.addShape("roundRect", {
    x: opts.x,
    y: opts.y,
    w: opts.w,
    h: opts.h,
    rectRadius: 0.14,
    fill: { color: opts.dark ? DARK.surface : LIGHT.surface },
    line: { color: t.borderStrong, width: 1.2 },
  });

  // Left IND blue strip
  slide.addShape("rect", {
    x: opts.x + 0.015,
    y: opts.y + 0.015,
    w: stripW,
    h: opts.h - 0.03,
    fill: { color: t.hsrpBlue },
    line: { color: t.hsrpBlue, width: 0 },
  });

  // Tiny Chakra dot + IND label
  const dotSize = 0.11;
  slide.addShape("ellipse", {
    x: opts.x + 0.015 + (stripW - dotSize) / 2,
    y: opts.y + opts.h * 0.2,
    w: dotSize,
    h: dotSize,
    fill: { color: t.hsrpBlue },
    line: { color: "FFFFFF", width: 0.9 },
  });
  slide.addText("IND", {
    x: opts.x + 0.015,
    y: opts.y + opts.h * 0.5,
    w: stripW,
    h: opts.h * 0.38,
    align: "center",
    valign: "middle",
    fontFace: FONT_MONO,
    fontSize: 7.5,
    bold: true,
    color: "FFFFFF",
  });

  // Plate center text
  slide.addText(opts.plateText, {
    x: opts.x + stripW + 0.14,
    y: opts.y,
    w: opts.w - stripW - rightW - 0.24,
    h: opts.h,
    align: opts.rightLabel ? "center" : "left",
    valign: "middle",
    fontFace: FONT_MONO,
    fontSize: opts.fontSize ?? 15,
    bold: true,
    charSpacing: 1.8,
    color: t.ink,
  });

  // Optional right clearance/status block
  if (opts.rightLabel && rightW > 0) {
    const toneBg =
      opts.rightTone === "danger"
        ? t.dangerBg
        : opts.rightTone === "warn"
        ? t.warnBg
        : opts.rightTone === "accent"
        ? t.accentSoft
        : t.okBg;
    const toneInk =
      opts.rightTone === "danger"
        ? t.dangerInk
        : opts.rightTone === "warn"
        ? t.warnInk
        : opts.rightTone === "accent"
        ? t.accent
        : t.okInk;

    slide.addShape("rect", {
      x: opts.x + opts.w - rightW - 0.015,
      y: opts.y + 0.015,
      w: rightW,
      h: opts.h - 0.03,
      fill: { color: toneBg },
      line: { color: t.border, width: 0.75 },
    });

    slide.addText(opts.rightLabel, {
      x: opts.x + opts.w - rightW - 0.015,
      y: opts.y,
      w: rightW,
      h: opts.h,
      align: "center",
      valign: "middle",
      fontFace: FONT_MONO,
      fontSize: 10,
      bold: true,
      charSpacing: 1.2,
      color: toneInk,
    });
  }
}

function addCard(
  slide: PptxGenJS.Slide,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    dark: boolean;
    fill?: string;
    borderColor?: string;
    topAccentColor?: string;
  }
) {
  const t = getTheme(opts.dark);
  slide.addShape("roundRect", {
    x: opts.x,
    y: opts.y,
    w: opts.w,
    h: opts.h,
    rectRadius: 0.08,
    fill: { color: opts.fill ?? t.surface },
    line: { color: opts.borderColor ?? t.border, width: 1 },
  });
  if (opts.topAccentColor) {
    slide.addShape("rect", {
      x: opts.x + 0.06,
      y: opts.y + 0.01,
      w: opts.w - 0.12,
      h: 0.045,
      fill: { color: opts.topAccentColor },
      line: { color: opts.topAccentColor, width: 0 },
    });
  }
}

function addStatusBadge(
  slide: PptxGenJS.Slide,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    text: string;
    tone: "ok" | "warn" | "danger" | "accent" | "neutral";
    dark: boolean;
  }
) {
  const t = getTheme(opts.dark);
  const bg =
    opts.tone === "ok"
      ? t.okBg
      : opts.tone === "warn"
      ? t.warnBg
      : opts.tone === "danger"
      ? t.dangerBg
      : opts.tone === "accent"
      ? t.accentSoft
      : t.subtle;
  const ink =
    opts.tone === "ok"
      ? t.okInk
      : opts.tone === "warn"
      ? t.warnInk
      : opts.tone === "danger"
      ? t.dangerInk
      : opts.tone === "accent"
      ? t.accent
      : t.secondary;

  slide.addShape("roundRect", {
    x: opts.x,
    y: opts.y,
    w: opts.w,
    h: opts.h,
    rectRadius: 0.14,
    fill: { color: bg },
    line: { color: bg, width: 0 },
  });
  slide.addText(opts.text, {
    x: opts.x,
    y: opts.y,
    w: opts.w,
    h: opts.h,
    align: "center",
    valign: "middle",
    fontFace: FONT_SANS,
    fontSize: 9.5,
    bold: true,
    color: ink,
  });
}

async function generateDeck() {
  if (!fs.existsSync(LOGO_LIGHT) || !fs.existsSync(LOGO_DARK)) {
    throw new Error("Missing brand logos in public/brand/");
  }

  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
  pptx.author = "GaadiClear Team";
  pptx.company = "GaadiClear";
  pptx.subject = "Infer-a-Thon Track 1 — Agentic Businesses in India (Superlinked SIE Serverless)";
  pptx.title = "GaadiClear — Pitch Deck";

  // Pre-generate real NPCI UPI 1.6 QR PNG for Slide 8 (Settlement Proof)
  const sampleUpi = buildUpiPaymentUri({
    amountInr: 435000,
    dealId: "CASE1",
    registrationNumber: "MH12AB4589",
    payeeVpa: "gaadiclear.demo@upi",
    payeeName: "GaadiClear Escrow Demo",
  });
  if (!sampleUpi.valid) {
    throw new Error(`Invalid sample UPI URI: ${sampleUpi.error}`);
  }
  const sampleUpiQrDataUrl = await QRCode.toDataURL(sampleUpi.uri, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#141413", light: "#FFFFFF" },
  });

  // =========================================================================
  // SLIDE 1 — COVER (DARK · Matte Instrument Cluster)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    slide.background = { color: DARK.canvas };

    // Top 3pt Signal Ochre bar
    slide.addShape("rect", {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.055,
      fill: { color: DARK.accent },
      line: { color: DARK.accent, width: 0 },
    });

    // Subtle matte instrument framing lines (left & right vertical rules)
    slide.addShape("line", {
      x: 0.75,
      y: 0.75,
      w: 11.833,
      h: 0,
      line: { color: DARK.border, width: 0.75 },
    });

    slide.addText("INFER-A-THON  ·  TRACK 1: AGENTIC BUSINESSES IN INDIA", {
      x: 0.75,
      y: 0.42,
      w: 8.0,
      h: 0.28,
      fontFace: FONT_MONO,
      fontSize: 9.5,
      bold: true,
      charSpacing: 1.8,
      color: DARK.accent,
    });

    slide.addText("SUPERLINKED SIE SERVERLESS", {
      x: 9.3,
      y: 0.42,
      w: 3.28,
      h: 0.28,
      align: "right",
      fontFace: FONT_MONO,
      fontSize: 9.5,
      bold: true,
      charSpacing: 1.5,
      color: DARK.muted,
    });

    // Centered Hero Logo
    const heroLogoH = 1.25;
    const heroLogoW = heroLogoH * LOGO_ASPECT;
    slide.addImage({
      path: LOGO_DARK,
      x: (13.333 - heroLogoW) / 2,
      y: 1.48,
      w: heroLogoW,
      h: heroLogoH,
    });

    // Signal Ochre horizon rule
    slide.addShape("rect", {
      x: (13.333 - 1.1) / 2,
      y: 2.94,
      w: 1.1,
      h: 0.045,
      fill: { color: DARK.accent },
      line: { color: DARK.accent, width: 0 },
    });

    // Iconic Indian HSRP Verification Plate
    addHsrpPlate(slide, {
      x: (13.333 - 5.9) / 2,
      y: 3.3,
      w: 5.9,
      h: 0.82,
      dark: true,
      plateText: "MH 12 AB 4589",
      rightLabel: "✓ CLEAR",
      rightTone: "ok",
      fontSize: 19,
    });

    // Main Pitch Headline
    slide.addText("Used-Car RTO Verification & Guardrail-Protected Escrow", {
      x: 1.1,
      y: 4.5,
      w: 11.133,
      h: 0.6,
      align: "center",
      fontFace: FONT_SANS,
      fontSize: 25,
      bold: true,
      color: DARK.ink,
    });

    // Concise Subtitle
    slide.addText(
      "Turning messy WhatsApp RC photos, bank Form 35 NOC PDFs, UPI screenshots & Marathi/Hindi voice notes into verified instant UPI QR & escrow payouts.",
      {
        x: 1.8,
        y: 5.14,
        w: 9.733,
        h: 0.65,
        align: "center",
        fontFace: FONT_SANS,
        fontSize: 13.5,
        color: DARK.secondary,
      }
    );

    // Bottom clean metadata bar
    slide.addShape("line", {
      x: 0.75,
      y: 6.42,
      w: 11.833,
      h: 0,
      line: { color: DARK.border, width: 0.75 },
    });

    const footerStats = [
      { label: "AI BACKBONE", value: "8+ Specialist SIE Models" },
      { label: "PAYMENTS & PROOF", value: "NPCI UPI QR · PDF/PNG" },
      { label: "COMPLIANCE", value: "MV Act 1988 · Rule 61" },
      { label: "VERIFICATION", value: "51/51 Automated Tests" },
    ];
    footerStats.forEach((st, idx) => {
      const fx = 0.75 + idx * 3.0;
      slide.addText(st.label, {
        x: fx,
        y: 6.56,
        w: 2.85,
        h: 0.22,
        fontFace: FONT_MONO,
        fontSize: 8.5,
        color: DARK.muted,
        charSpacing: 1.2,
      });
      slide.addText(st.value, {
        x: fx,
        y: 6.8,
        w: 2.85,
        h: 0.28,
        fontFace: FONT_SANS,
        fontSize: 11.5,
        bold: true,
        color: DARK.ink,
      });
    });
  }

  // =========================================================================
  // SLIDE 2 — THE PROBLEM (LIGHT · RC Paper)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: false,
      pageNum: 2,
      kicker: "01 · The Problem",
      headline: "India’s Used-Car Market Runs on Unverified WhatsApp Chats",
      subtitle:
        "Peer-to-peer and broker deals move lakhs of rupees over unstructured photos, PDFs, and regional voice notes—with zero compliance checks.",
    });

    const problems = [
      {
        num: "01",
        tag: "HIGHEST LOSS RISK",
        tone: "danger" as const,
        title: "Hidden Bank Loans (Hypothecation)",
        body: "Buyers transfer ₹4L–₹10L without verifying if an active ICICI/HDFC bank loan still sits on the RC—or if a genuine Form 35 NOC exists under Motor Vehicles Rule 61.",
        evidence: "Result: RTO blocks ownership transfer; bank can repossess the car.",
      },
      {
        num: "02",
        tag: "UNSTRUCTURED DATA",
        tone: "warn" as const,
        title: "Messy Vernacular Evidence",
        body: "Real deals mix RC smart card photos, handwritten bech-nama slips, Parivahan e-challan PDFs, UPI screenshots, and Marathi/Hindi voice notes referencing “2021 chi silver City”.",
        evidence: "Result: Unpaid traffic challans and wrong vehicle matches slip through.",
      },
      {
        num: "03",
        tag: "TRUST DEFICIT",
        tone: "accent" as const,
        title: "UPI Disputes & Zero Audit Trail",
        body: "Third-party UPI tokens arrive from relatives’ accounts, sellers push for off-platform cash without NOC, and WhatsApp arguments escalate into legal threats.",
        evidence: "Result: Buyers & brokers lose money with no tamper-proof deal record.",
      },
    ];

    problems.forEach((p, idx) => {
      const cx = 0.65 + idx * 4.11;
      addCard(slide, {
        x: cx,
        y: 1.9,
        w: 3.82,
        h: 3.65,
        dark: false,
      });

      slide.addText(p.num, {
        x: cx + 0.24,
        y: 2.1,
        w: 0.6,
        h: 0.34,
        fontFace: FONT_MONO,
        fontSize: 15,
        bold: true,
        color: LIGHT.accent,
      });

      addStatusBadge(slide, {
        x: cx + 1.92,
        y: 2.13,
        w: 1.66,
        h: 0.28,
        text: p.tag,
        tone: p.tone,
        dark: false,
      });

      slide.addText(p.title, {
        x: cx + 0.24,
        y: 2.58,
        w: 3.34,
        h: 0.56,
        fontFace: FONT_SANS,
        fontSize: 15.5,
        bold: true,
        color: LIGHT.ink,
      });

      slide.addText(p.body, {
        x: cx + 0.24,
        y: 3.2,
        w: 3.34,
        h: 1.45,
        fontFace: FONT_SANS,
        fontSize: 11.5,
        color: LIGHT.secondary,
        valign: "top",
      });

      slide.addShape("line", {
        x: cx + 0.24,
        y: 4.78,
        w: 3.34,
        h: 0,
        line: { color: LIGHT.border, width: 0.75 },
      });

      slide.addText(p.evidence, {
        x: cx + 0.24,
        y: 4.9,
        w: 3.34,
        h: 0.5,
        fontFace: FONT_SANS,
        fontSize: 10.5,
        bold: true,
        color: LIGHT.ink,
      });
    });

    // Bottom Market Gap Anchor Bar (Dark Asphalt contrast strip)
    addCard(slide, {
      x: 0.65,
      y: 5.8,
      w: 12.033,
      h: 0.92,
      dark: true,
      fill: LIGHT.anchorBg,
      borderColor: LIGHT.anchorBg,
      topAccentColor: LIGHT.accent,
    });

    slide.addText("THE MARKET GAP", {
      x: 0.92,
      y: 5.95,
      w: 2.2,
      h: 0.24,
      fontFace: FONT_MONO,
      fontSize: 9,
      bold: true,
      charSpacing: 1.4,
      color: DARK.accent,
    });

    slide.addText(
      "Cars24 & Spinny charge 8–15% dealer margins via rigid web forms. Zero consumer agents audit Indian WhatsApp deal streams, enforce Rule 61 NOC gates, and protect peer-to-peer escrow payouts.",
      {
        x: 0.92,
        y: 6.2,
        w: 11.45,
        h: 0.44,
        fontFace: FONT_SANS,
        fontSize: 12,
        color: LIGHT.anchorInk,
      }
    );
  }

  // =========================================================================
  // SLIDE 3 — THE SOLUTION: 4-STEP WORKFLOW (LIGHT · RC Paper)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: false,
      pageNum: 3,
      kicker: "02 · The Solution",
      headline: "From Messy Deal Stream to Safe Escrow & Receipt in 5 Tabs",
      subtitle:
        "No overcrowded dashboard—GaadiClear guides buyers, sellers, and brokers through one crisp decision per step in English, हिन्दी, or मराठी.",
    });

    // Top 5-Tab Stepper Bar matching actual live app UI
    const stepLabels = [
      "1 · RTO Check",
      "2 · Sent Papers",
      "3 · Guarded Chat",
      "4 · Safe Pay",
      "5 · Receipt",
    ];
    stepLabels.forEach((lbl, idx) => {
      const sx = 0.65 + idx * 2.44;
      const isFirst = idx === 0;
      const isReceipt = idx === 4;
      slide.addText(lbl, {
        x: sx,
        y: 1.84,
        w: 2.27,
        h: 0.34,
        align: "center",
        fontFace: FONT_SANS,
        fontSize: 11,
        bold: true,
        color: isFirst ? LIGHT.accent : isReceipt ? LIGHT.okInk : LIGHT.secondary,
      });
      slide.addShape("rect", {
        x: sx,
        y: 2.2,
        w: 2.27,
        h: isFirst ? 0.045 : 0.02,
        fill: { color: isFirst ? LIGHT.accent : isReceipt ? LIGHT.okInk : LIGHT.borderStrong },
        line: {
          color: isFirst ? LIGHT.accent : isReceipt ? LIGHT.okInk : LIGHT.borderStrong,
          width: 0,
        },
      });
    });

    const steps = [
      {
        num: "STEP 01",
        title: "RTO & 5 Mandatory Checks",
        points: [
          "Instant Vahan Car Kundli for any Indian or BH plate + owner history",
          "Two-line Vahan vs. Physical Paper audit (RC, Loan NOC, Challans, Ins., PUC)",
          "Zero-Trust Document Firewall blocks fake PDFs & wrong-vehicle uploads",
        ],
        outcome: "Blocks unsafe deals early",
        tone: "accent" as const,
      },
      {
        num: "STEP 02",
        title: "Structured 2×2 Evidence",
        points: [
          "Reads RC photos, Form 35 PDFs, UPI slips & Marathi/Hindi voice",
          "Replaces raw OCR walls with clean 2×2 factual cards",
          "Cross-matches chassis last-5 & financier against Vahan 2FA",
        ],
        outcome: "Zero guesswork on documents",
        tone: "neutral" as const,
      },
      {
        num: "STEP 03",
        title: "Guarded WhatsApp Reply",
        points: [
          "Auto-drafts polite EN / HI / MR updates with audio playback",
          "Qwen3Guard blocks threats, abuse & off-platform cash coercion",
          "Auto-rewrites hostile drafts into Formal Escrow Notices",
        ],
        outcome: "Compliant bilingual comms",
        tone: "warn" as const,
      },
      {
        num: "STEP 04 & 05",
        title: "Instant UPI QR & Receipt",
        points: [
          "Full-balance ledger (no ₹50k cap): Price − Token − Unpaid Challans",
          "UPI QR up to the ₹1L/day limit, RTGS/NEFT/IMPS above it, Razorpay checkout (test mode)",
          "Branded PDF & PNG receipts (MV Act 1988) + permanent SOLD lock",
        ],
        outcome: "Instant QR · Tamper-proof",
        tone: "ok" as const,
      },
    ];

    steps.forEach((st, idx) => {
      const cx = 0.65 + idx * 3.08;
      addCard(slide, {
        x: cx,
        y: 2.48,
        w: 2.8,
        h: 4.18,
        dark: false,
      });

      slide.addText(st.num, {
        x: cx + 0.2,
        y: 2.66,
        w: 2.4,
        h: 0.24,
        fontFace: FONT_MONO,
        fontSize: 9.5,
        bold: true,
        color: LIGHT.accent,
        charSpacing: 1.4,
      });

      slide.addText(st.title, {
        x: cx + 0.2,
        y: 2.94,
        w: 2.4,
        h: 0.54,
        fontFace: FONT_SANS,
        fontSize: 14,
        bold: true,
        color: LIGHT.ink,
      });

      st.points.forEach((pt, pIdx) => {
        slide.addText(`•  ${pt}`, {
          x: cx + 0.2,
          y: 3.58 + pIdx * 0.78,
          w: 2.4,
          h: 0.72,
          fontFace: FONT_SANS,
          fontSize: 10.5,
          color: LIGHT.secondary,
          valign: "top",
        });
      });

      addStatusBadge(slide, {
        x: cx + 0.2,
        y: 6.1,
        w: 2.4,
        h: 0.34,
        text: st.outcome,
        tone: st.tone,
        dark: false,
      });
    });
  }

  // =========================================================================
  // SLIDE 4 — PRODUCT UI SHOWCASE: REAL COMPONENTS (DARK · Matte Cluster)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: true,
      pageNum: 4,
      kicker: "03 · Product Experience",
      headline: "Designed Like an Indian RC Smart Card & Instrument Cluster",
      subtitle:
        "High-contrast tactile components—HSRP plate search, dark vehicle anchor banner, 5-row compliance checks, and 2×2 extracted evidence cards.",
    });

    // LEFT COLUMN: Authentic Dark Vehicle Anchor + 5-Row Mandatory Checks (Case 4 live state)
    const lx = 0.65;
    const lw = 6.2;

    // Zone 2 Vehicle Anchor Card with 2pt Signal Ochre top bar
    addCard(slide, {
      x: lx,
      y: 1.88,
      w: lw,
      h: 1.24,
      dark: true,
      fill: DARK.anchorBg,
      borderColor: DARK.borderStrong,
      topAccentColor: DARK.accent,
    });

    // Transparent Official Tata OEM Logo beside Car Name
    addContainedPng(slide, path.join(CAR_LOGOS_DIR, "tata.png"), {
      x: lx + 0.24,
      y: 2.06,
      w: 0.44,
      h: 0.34,
    });

    slide.addText("Tata Nexon XZ+ · 2022", {
      x: lx + 0.78,
      y: 2.06,
      w: 3.4,
      h: 0.36,
      fontFace: FONT_SANS,
      fontSize: 16,
      bold: true,
      color: DARK.ink,
    });

    addStatusBadge(slide, {
      x: lx + lw - 1.38,
      y: 2.08,
      w: 1.14,
      h: 0.3,
      text: "Locked",
      tone: "danger",
      dark: true,
    });

    slide.addText("MH 02 EX 9012  ·  Chassis …01244", {
      x: lx + 0.24,
      y: 2.6,
      w: 3.6,
      h: 0.3,
      fontFace: FONT_MONO,
      fontSize: 10.5,
      color: DARK.anchorMuted,
    });

    slide.addText("Balance  ₹4,20,000", {
      x: lx + 3.8,
      y: 2.58,
      w: 2.16,
      h: 0.32,
      align: "right",
      fontFace: FONT_MONO,
      fontSize: 13.5,
      bold: true,
      color: DARK.ink,
    });

    // 5 Mandatory Check Rows Card
    addCard(slide, {
      x: lx,
      y: 3.3,
      w: lw,
      h: 3.4,
      dark: true,
      fill: DARK.surface,
      borderColor: DARK.border,
    });

    const checks = [
      { idx: "1. Chassis & RC", sub: "97% match · RC & docs verified", status: "OK", tone: "ok" as const },
      { idx: "2. Loan NOC", sub: "ICICI loan active · Form 35 NOC needed", status: "Blocked", tone: "danger" as const },
      { idx: "3. Fines & UPI", sub: "0 challans · UPI ₹2,30,000 verified", status: "OK", tone: "ok" as const },
      { idx: "4. Vehicle Insurance", sub: "Vahan valid till May 2027 · awaits PDF", status: "Upload Needed", tone: "warn" as const },
      { idx: "5. PUC Certificate", sub: "Vahan valid till Jun 2027 · awaits PDF", status: "Upload Needed", tone: "warn" as const },
    ];

    checks.forEach((chk, i) => {
      const ry = 3.44 + i * 0.64;
      if (i > 0) {
        slide.addShape("line", {
          x: lx + 0.2,
          y: ry - 0.06,
          w: lw - 0.4,
          h: 0,
          line: { color: DARK.border, width: 0.6 },
        });
      }
      slide.addText(chk.idx, {
        x: lx + 0.24,
        y: ry,
        w: 3.6,
        h: 0.26,
        fontFace: FONT_SANS,
        fontSize: 11.5,
        bold: true,
        color: DARK.ink,
      });
      slide.addText(chk.sub, {
        x: lx + 0.24,
        y: ry + 0.25,
        w: 4.1,
        h: 0.24,
        fontFace: FONT_SANS,
        fontSize: 9.5,
        color: chk.tone === "danger" ? DARK.dangerInk : DARK.secondary,
      });
      addStatusBadge(slide, {
        x: lx + lw - 1.48,
        y: ry + 0.08,
        w: 1.26,
        h: 0.3,
        text: chk.status,
        tone: chk.tone,
        dark: true,
      });
    });

    // RIGHT COLUMN: HSRP Plate Finder + Recessed 2x2 Evidence Card + Guardrail Callout
    const rx = 7.15;
    const rw = 5.533;

    // Interactive HSRP Plate Lookup Mockup
    addHsrpPlate(slide, {
      x: rx,
      y: 1.88,
      w: rw,
      h: 0.68,
      dark: true,
      plateText: "MH 02 EX 9012",
      rightLabel: "CHECK",
      rightTone: "accent",
      fontSize: 15,
    });

    // Structured 2x2 Extracted Evidence Card
    addCard(slide, {
      x: rx,
      y: 2.74,
      w: rw,
      h: 2.32,
      dark: true,
      fill: DARK.surface,
      borderColor: DARK.border,
    });

    addStatusBadge(slide, {
      x: rx + 0.22,
      y: 2.92,
      w: 0.56,
      h: 0.28,
      text: "IMG",
      tone: "neutral",
      dark: true,
    });
    slide.addText("RC Smart Card", {
      x: rx + 0.88,
      y: 2.9,
      w: 2.8,
      h: 0.32,
      fontFace: FONT_SANS,
      fontSize: 13,
      bold: true,
      color: DARK.ink,
    });
    addStatusBadge(slide, {
      x: rx + rw - 1.38,
      y: 2.92,
      w: 1.16,
      h: 0.28,
      text: "Active Loan",
      tone: "danger",
      dark: true,
    });

    // Recessed #121211 2x2 Readout Grid
    addCard(slide, {
      x: rx + 0.22,
      y: 3.36,
      w: rw - 0.44,
      h: 1.48,
      dark: true,
      fill: DARK.strip,
      borderColor: DARK.border,
    });

    const facts = [
      { k: "CHASSIS", v: "…01244", x: rx + 0.4, y: 3.5 },
      { k: "OWNER", v: "Vivek Nair", x: rx + 3.0, y: 3.5 },
      { k: "BANK", v: "ICICI Bank Ltd", x: rx + 0.4, y: 4.18 },
      { k: "REG NO", v: "MH 02 EX 9012", x: rx + 3.0, y: 4.18 },
    ];
    facts.forEach((f) => {
      slide.addText(f.k, {
        x: f.x,
        y: f.y,
        w: 2.2,
        h: 0.2,
        fontFace: FONT_MONO,
        fontSize: 8.5,
        bold: true,
        color: "9C9A92",
        charSpacing: 1.2,
      });
      slide.addText(f.v, {
        x: f.x,
        y: f.y + 0.21,
        w: 2.3,
        h: 0.28,
        fontFace: FONT_MONO,
        fontSize: 11.5,
        bold: true,
        color: DARK.ink,
      });
    });

    // Bottom Right Highlight: Instant Form 35 NOC Unlock Flow
    addCard(slide, {
      x: rx,
      y: 5.24,
      w: rw,
      h: 1.46,
      dark: true,
      fill: DARK.okBg,
      borderColor: "244533",
    });

    slide.addText("ZERO-TRUST FIREWALL + LIVE UNLOCK", {
      x: rx + 0.24,
      y: 5.4,
      w: 4.9,
      h: 0.24,
      fontFace: FONT_MONO,
      fontSize: 9,
      bold: true,
      charSpacing: 1.3,
      color: DARK.okInk,
    });
    slide.addText(
      "Document Firewall rejects wrong-car or malicious PDFs (HTTP 422 + FRAUD_ALERT). Verified ICICI Form 35 PDF clears Rule 61 → Locked flips to ✓ Safe live.",
      {
        x: rx + 0.24,
        y: 5.7,
        w: rw - 0.48,
        h: 0.86,
        fontFace: FONT_SANS,
        fontSize: 11,
        color: DARK.ink,
      }
    );
  }

  // =========================================================================
  // SLIDE 5 — SIE MULTI-MODEL ARCHITECTURE (DARK · Matte Cluster)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: true,
      pageNum: 5,
      kicker: "04 · AI Architecture",
      headline: "Specialist Open Models Orchestrated on Superlinked SIE Serverless",
      subtitle:
        "All inference routes through api.superlinked.com/v1 using task-specific open models in parallel—faster, cheaper, and auditable per step.",
    });

    const models = [
      {
        stage: "INGEST · PHOTO OCR",
        slug: "zai-org/GLM-OCR",
        role: "Reads RC smart cards, handwritten bech-nama slips & UPI token screenshots",
        tone: "accent" as const,
      },
      {
        stage: "INGEST · PDF OCR + FAILOVER",
        slug: "lightonai/LightOnOCR-2-1B",
        role: "Parses Form 35 NOC, Challan, Insurance & PUC PDFs (retry + GLM-OCR failover)",
        tone: "accent" as const,
      },
      {
        stage: "INGEST · VOICE STT",
        slug: "openai/whisper-large-v3-turbo",
        role: "Transcribes Marathi, Hindi, Hinglish & English WhatsApp voice notes",
        tone: "accent" as const,
      },
      {
        stage: "MATCH · EMBED + RERANK",
        slug: "snowflake-arctic-embed-l-v2.0 + Qwen/Qwen3-Reranker-4B",
        role: "Cross-matches messy car references against RC/chassis (0.75 confidence gate)",
        tone: "neutral" as const,
      },
      {
        stage: "REASON · JSON & MATH",
        slug: "Qwen/Qwen3.8-27B-FP8",
        role: "Outputs typed DealAnalysisResult JSON, escrow ledger & EN/HI/MR copy",
        tone: "neutral" as const,
      },
      {
        stage: "COMPLIANCE · ZERO-SHOT",
        slug: "MoritzLaurer/deberta-v3-large-zeroshot-v2.0",
        role: "Deterministic yes/no checks on hypothecation closure & challan settlement",
        tone: "ok" as const,
      },
      {
        stage: "PRIVACY · PII NER",
        slug: "numind/NuNER_Zero-span",
        role: "Detects & redacts Aadhaar, PAN & Indian phone numbers across outputs",
        tone: "ok" as const,
      },
      {
        stage: "SAFETY · GUARDRAIL",
        slug: "Qwen/Qwen3Guard-Gen-4B",
        role: "Screens every outgoing draft for threats, abuse & off-platform escrow bypass",
        tone: "warn" as const,
      },
    ];

    // 2 columns x 4 rows crisp model cards
    models.forEach((m, idx) => {
      const col = idx < 4 ? 0 : 1;
      const row = idx % 4;
      const mx = 0.65 + col * 6.18;
      const my = 1.88 + row * 1.1;

      addCard(slide, {
        x: mx,
        y: my,
        w: 5.85,
        h: 0.96,
        dark: true,
        fill: DARK.surface,
        borderColor: DARK.border,
      });

      slide.addText(m.stage, {
        x: mx + 0.2,
        y: my + 0.1,
        w: 2.3,
        h: 0.2,
        fontFace: FONT_MONO,
        fontSize: 8.2,
        bold: true,
        color:
          m.tone === "ok"
            ? DARK.okInk
            : m.tone === "warn"
            ? DARK.warnInk
            : DARK.accent,
        charSpacing: 1.1,
      });

      slide.addText(m.slug, {
        x: mx + 0.2,
        y: my + 0.31,
        w: 5.45,
        h: 0.26,
        fontFace: FONT_MONO,
        fontSize: 10.5,
        bold: true,
        color: DARK.ink,
      });

      slide.addText(m.role, {
        x: mx + 0.2,
        y: my + 0.6,
        w: 5.45,
        h: 0.28,
        fontFace: FONT_SANS,
        fontSize: 9.8,
        color: DARK.secondary,
      });
    });

    // Bottom Strip: Live Diagnostics + Offline Fallback
    addCard(slide, {
      x: 0.65,
      y: 6.3,
      w: 12.033,
      h: 0.5,
      dark: true,
      fill: DARK.strip,
      borderColor: DARK.borderStrong,
    });
    slide.addText(
      "8-Model Live Health Prober (/api/sie-health, 15s cache)  ·  PDF Cold-Start Failover  ·  Graceful Offline Fallback",
      {
        x: 0.88,
        y: 6.38,
        w: 11.55,
        h: 0.34,
        valign: "middle",
        fontFace: FONT_MONO,
        fontSize: 9.8,
        color: DARK.secondary,
      }
    );
  }

  // =========================================================================
  // SLIDE 6 — DETERMINISTIC RULE GATES & GUARDRAILS (LIGHT · RC Paper)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: false,
      pageNum: 6,
      kicker: "05 · Deterministic Controls",
      headline: "AI Extracts Evidence. Hard Rule Gates Decide When Money Moves.",
      subtitle:
        "LLMs never hold unilateral authority over payouts—every deal must clear three hard deterministic gates and a Zero-Trust Document Firewall.",
    });

    const gates = [
      {
        badge: "HARD LOCK · RULE 61",
        tone: "danger" as const,
        title: "Loan NOC & Document Firewall",
        rule: "active_on_rc && !form_35_noc_verified  →  payout_unlocked = false",
        bullets: [
          "Only verified PDF or photo OCR artifacts can clear an active bank loan",
          "Zero-Trust Document Firewall blocks wrong slot, wrong car, PDF JS & prompt injection (422)",
          "Raw .txt uploads or seller voice claims (“loan closed”) are immediately locked",
        ],
      },
      {
        badge: "AMBIGUITY · < 0.75",
        tone: "warn" as const,
        title: "Never-Guess Confidence Gate",
        rule: "match_confidence < 0.75 || unknown_upi_sender  →  NEEDS_CLARIFICATION",
        bullets: [
          "Refuses to hallucinate when a ₹10k UPI arrives from an unlinked account",
          "Pauses in interactive clarification & keeps UPI QR locked until confirmed",
          "Recomputes exact net payable and issues a fresh signed dealStateToken",
        ],
      },
      {
        badge: "SAFETY · QWEN3GUARD",
        tone: "ok" as const,
        title: "Multilingual Safety & Anti-Bypass Gate",
        rule: "threat || abuse || off_platform_cash_coercion  →  BLOCK & REWRITE",
        bullets: [
          "Blocks police threats & abuse across English, Hindi, Hinglish, Marathi & Devanagari",
          "Catches obfuscated spellings (f.i.r, f r a u d) and “skip escrow without NOC”",
          "Rewrites to a compliant Formal Escrow Notice & logs FRAUD_ALERT automatically",
        ],
      },
    ];

    gates.forEach((g, idx) => {
      const gx = 0.65 + idx * 4.11;
      addCard(slide, {
        x: gx,
        y: 1.9,
        w: 3.82,
        h: 4.82,
        dark: false,
        topAccentColor:
          g.tone === "danger"
            ? LIGHT.dangerInk
            : g.tone === "warn"
            ? LIGHT.warnInk
            : LIGHT.okInk,
      });

      addStatusBadge(slide, {
        x: gx + 0.24,
        y: 2.16,
        w: 2.0,
        h: 0.28,
        text: g.badge,
        tone: g.tone,
        dark: false,
      });

      slide.addText(g.title, {
        x: gx + 0.24,
        y: 2.58,
        w: 3.34,
        h: 0.54,
        fontFace: FONT_SANS,
        fontSize: 15,
        bold: true,
        color: LIGHT.ink,
      });

      // Recessed monospace invariant strip
      addCard(slide, {
        x: gx + 0.24,
        y: 3.22,
        w: 3.34,
        h: 0.64,
        dark: false,
        fill: LIGHT.strip,
        borderColor: LIGHT.border,
      });
      slide.addText(g.rule, {
        x: gx + 0.34,
        y: 3.28,
        w: 3.14,
        h: 0.52,
        valign: "middle",
        fontFace: FONT_MONO,
        fontSize: 8.8,
        bold: true,
        color: LIGHT.ink,
      });

      g.bullets.forEach((b, bIdx) => {
        slide.addText(`•  ${b}`, {
          x: gx + 0.24,
          y: 4.06 + bIdx * 0.84,
          w: 3.34,
          h: 0.78,
          fontFace: FONT_SANS,
          fontSize: 10.8,
          color: LIGHT.secondary,
          valign: "top",
        });
      });
    });
  }

  // =========================================================================
  // SLIDE 7 — 5 LIVE DEMO CASES (LIGHT · RC Paper)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: false,
      pageNum: 7,
      kicker: "06 · Live Demonstration",
      headline: "Verified Across 5 Real-World Indian Used-Car Scenarios",
      subtitle:
        "Every preset runs live with 20 official transparent OEM logos, interactive document uploads, instant UPI QR & official receipts.",
    });

    // Clean Ledger Container
    addCard(slide, {
      x: 0.65,
      y: 1.88,
      w: 12.033,
      h: 4.86,
      dark: false,
    });

    // Header Row
    slide.addShape("rect", {
      x: 0.66,
      y: 1.89,
      w: 12.013,
      h: 0.46,
      fill: { color: LIGHT.strip },
      line: { color: LIGHT.border, width: 0.5 },
    });

    const cols = [
      { label: "CASE & VEHICLE", x: 0.88, w: 2.55 },
      { label: "HSRP PLATE", x: 3.5, w: 1.7 },
      { label: "MESSY REAL-WORLD INPUT", x: 5.28, w: 4.35 },
      { label: "AGENT OUTCOME", x: 9.75, w: 2.7 },
    ];
    cols.forEach((c) => {
      slide.addText(c.label, {
        x: c.x,
        y: 1.98,
        w: c.w,
        h: 0.28,
        fontFace: FONT_MONO,
        fontSize: 8.8,
        bold: true,
        color: LIGHT.muted,
        charSpacing: 1.2,
      });
    });

    const cases = [
      {
        title: "Case 1 · All Papers Clear",
        car: "Hyundai i20 Asta 2021",
        logo: "hyundai.png",
        plate: "MH 12 AB 4589",
        input: "RC photo + HDFC Form 35 NOC + Zero-challan + ₹50k UPI + Insurance & PUC",
        badge: "✓ Safe · ₹4,35,000",
        tone: "ok" as const,
      },
      {
        title: "Case 2 · Marathi Voice + Slip",
        car: "Honda City V MT 2021",
        logo: "honda.png",
        plate: "MH 14 JK 7721",
        input: "Marathi voice (“2021 chi silver City”) + handwritten slip + ₹2,000 challan",
        badge: "✓ Challan Cut · ₹4,98,000",
        tone: "ok" as const,
      },
      {
        title: "Case 3 · Unknown UPI + Note",
        car: "Maruti Swift ZXI 2020",
        logo: "maruti.png",
        plate: "MH 01 DR 3310",
        input: "Unlabelled ₹10k third-party UPI + smudged challan split (52% confidence)",
        badge: "Clarify · Interactive Ask",
        tone: "warn" as const,
      },
      {
        title: "Case 4 · Bank Loan Pending",
        car: "Tata Nexon XZ+ 2022",
        logo: "tata.png",
        plate: "MH 02 EX 9012",
        input: "Active ICICI loan on RC + voice asking for payout before sending Form 35",
        badge: "Loan Locked · ₹4,20,000",
        tone: "danger" as const,
      },
      {
        title: "Case 5 · Rude Message Fixed",
        car: "Tata Nexon XZ+ 2022",
        logo: "tata.png",
        plate: "MH 02 EX 9012",
        input: "Hostile draft threatening police case / calling seller “fraud / dhokhebaaz”",
        badge: "Fixed · Guardrail Rewrite",
        tone: "warn" as const,
      },
    ];

    cases.forEach((c, idx) => {
      const ry = 2.46 + idx * 0.84;
      if (idx > 0) {
        slide.addShape("line", {
          x: 0.85,
          y: ry - 0.08,
          w: 11.633,
          h: 0,
          line: { color: LIGHT.border, width: 0.6 },
        });
      }

      slide.addText(c.title, {
        x: 0.88,
        y: ry + 0.03,
        w: 2.55,
        h: 0.28,
        fontFace: FONT_SANS,
        fontSize: 11.5,
        bold: true,
        color: LIGHT.ink,
      });

      // Official transparent OEM logo beside car model
      addContainedPng(slide, path.join(CAR_LOGOS_DIR, c.logo), {
        x: 0.88,
        y: ry + 0.34,
        w: 0.34,
        h: 0.24,
      });

      slide.addText(c.car, {
        x: 1.28,
        y: ry + 0.34,
        w: 2.15,
        h: 0.24,
        fontFace: FONT_SANS,
        fontSize: 9.8,
        color: LIGHT.muted,
      });

      // Mini HSRP badge pill
      addHsrpPlate(slide, {
        x: 3.48,
        y: ry + 0.14,
        w: 1.66,
        h: 0.38,
        dark: false,
        plateText: c.plate,
        fontSize: 9.5,
      });

      slide.addText(c.input, {
        x: 5.28,
        y: ry + 0.06,
        w: 4.3,
        h: 0.56,
        valign: "middle",
        fontFace: FONT_SANS,
        fontSize: 10.5,
        color: LIGHT.secondary,
      });

      addStatusBadge(slide, {
        x: 9.75,
        y: ry + 0.14,
        w: 2.68,
        h: 0.36,
        text: c.badge,
        tone: c.tone,
        dark: false,
      });
    });
  }

  // =========================================================================
  // SLIDE 8 — MULTI-PARTY DEAL ROOMS, LOGS & RECEIPTS (DARK · Matte Cluster)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: true,
      pageNum: 8,
      kicker: "07 · End-to-End Trust Layer",
      headline: "Multi-Party Deal Rooms, Instant UPI QR & Official Receipts",
      subtitle:
        "Built for real Indian car deals between Brokers, Buyers & Sellers—with auth-gated codes, append-only logs, instant UPI QR & statutory receipts.",
    });

    const pillars = [
      {
        tag: "ROLE SEPARATION",
        tone: "accent" as const,
        title: "Auth-Gated Codes & RBAC",
        highlight: "GC8492X7A9",
        highlightLabel: "SIGN-IN REQUIRED INVITE CODE",
        hasQr: false,
        bullets: [
          "Sign-in required before joining private deals via 10-char share codes",
          "Explicit Broker / Buyer / Seller slot claiming (409 hijack block)",
          "Strict Seller Portal: RTO, Papers, Chat & Receipt — never Escrow (403)",
        ],
      },
      {
        tag: "IMMUTABLE TRAIL",
        tone: "danger" as const,
        title: "Tamper-Proof Per-Case Logs",
        highlight: "HTTP 405",
        highlightLabel: "PUT / PATCH / DELETE BLOCKED",
        hasQr: false,
        bullets: [
          "Append-only history visible to Broker, Buyer & Seller with IST timestamps",
          "Auto-labels VERIFIED_MATCH, DEAL_MISMATCH & Firewall FRAUD_ALERT",
          "Server rules always override caller verdicts—cannot downgrade alerts",
        ],
      },
      {
        tag: "INSTANT UPI QR & PROOF",
        tone: "ok" as const,
        title: "NPCI UPI QR, Escrow & Receipts",
        highlight: "NPCI UPI 1.6",
        highlightLabel: "HMAC-SHA256 + MV ACT 1988",
        hasQr: true,
        bullets: [
          "UPI QR for amounts up to ₹1L; RTGS/NEFT/IMPS bank transfer for the balance",
          "Branded PDF & PNG receipts with car logo, HSRP plate & Indian rupee words",
          "Cites MV Act 1988 Sec. 50/51/157 & Rule 61 + TEST/DEMO tag & SOLD lock",
        ],
      },
    ];

    pillars.forEach((p, idx) => {
      const px = 0.65 + idx * 4.11;
      addCard(slide, {
        x: px,
        y: 1.9,
        w: 3.82,
        h: 4.82,
        dark: true,
        fill: DARK.surface,
        borderColor: DARK.border,
      });

      addStatusBadge(slide, {
        x: px + 0.24,
        y: 2.12,
        w: 1.85,
        h: 0.28,
        text: p.tag,
        tone: p.tone,
        dark: true,
      });

      slide.addText(p.title, {
        x: px + 0.24,
        y: 2.52,
        w: 3.34,
        h: 0.5,
        fontFace: FONT_SANS,
        fontSize: 15,
        bold: true,
        color: DARK.ink,
      });

      // Recessed metric readout box (#121211)
      addCard(slide, {
        x: px + 0.24,
        y: 3.12,
        w: 3.34,
        h: 0.86,
        dark: true,
        fill: DARK.strip,
        borderColor: DARK.borderStrong,
      });

      const textW = p.hasQr ? 2.22 : 3.06;
      slide.addText(p.highlightLabel, {
        x: px + 0.38,
        y: 3.22,
        w: textW,
        h: 0.2,
        fontFace: FONT_MONO,
        fontSize: 7.8,
        color: "9C9A92",
        charSpacing: 1.1,
      });
      slide.addText(p.highlight, {
        x: px + 0.38,
        y: 3.46,
        w: textW,
        h: 0.4,
        fontFace: FONT_MONO,
        fontSize: 16,
        bold: true,
        color:
          p.tone === "ok"
            ? DARK.okInk
            : p.tone === "danger"
            ? DARK.dangerInk
            : DARK.accent,
      });

      if (p.hasQr) {
        slide.addImage({
          data: sampleUpiQrDataUrl,
          x: px + 2.74,
          y: 3.19,
          w: 0.72,
          h: 0.72,
        });
      }

      p.bullets.forEach((b, bIdx) => {
        slide.addText(`•  ${b}`, {
          x: px + 0.24,
          y: 4.18 + bIdx * 0.8,
          w: 3.34,
          h: 0.74,
          fontFace: FONT_SANS,
          fontSize: 10.6,
          color: DARK.secondary,
          valign: "top",
        });
      });
    });
  }

  // =========================================================================
  // SLIDE 9 — ENGINEERING RIGOR & SECURITY PROOF (LIGHT · RC Paper)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: false,
      pageNum: 9,
      kicker: "08 · Engineering & Security",
      headline: "Production-Hardened Stack — Audited & Verified End to End",
      subtitle:
        "Next.js 14.2.35 (TypeScript) · Tailwind CSS · Superlinked SIE · Supabase · NPCI UPI QR · Razorpay · jsPDF · Resend.",
    });

    // 4 Real Verified Quantitative Anchors
    const metrics = [
      { val: "51 / 51", label: "Security, Rule & UPI QR Tests Passing" },
      { val: "8+ Models", label: "Verified SIE Serverless Open Models" },
      { val: "13 APIs", label: "Zero-Trust Hardened Route Handlers" },
      { val: "20 OEMs", label: "Official Transparent Car Brand Logos" },
    ];

    metrics.forEach((m, idx) => {
      const mx = 0.65 + idx * 3.08;
      addCard(slide, {
        x: mx,
        y: 1.88,
        w: 2.8,
        h: 1.3,
        dark: false,
      });
      slide.addText(m.val, {
        x: mx + 0.22,
        y: 2.04,
        w: 2.36,
        h: 0.48,
        fontFace: FONT_MONO,
        fontSize: 23,
        bold: true,
        color: idx === 0 ? LIGHT.okInk : LIGHT.ink,
      });
      slide.addText(m.label, {
        x: mx + 0.22,
        y: 2.58,
        w: 2.36,
        h: 0.44,
        fontFace: FONT_SANS,
        fontSize: 10.5,
        color: LIGHT.secondary,
      });
    });

    // Two structured proof cards below
    addCard(slide, {
      x: 0.65,
      y: 3.44,
      w: 5.88,
      h: 3.28,
      dark: false,
    });
    slide.addText("CYBERSECURITY & INTEGRITY CONTROLS", {
      x: 0.9,
      y: 3.64,
      w: 5.3,
      h: 0.26,
      fontFace: FONT_MONO,
      fontSize: 9.5,
      bold: true,
      color: LIGHT.accent,
      charSpacing: 1.3,
    });

    const secItems = [
      "Sign-in required for private share-code joins & Supabase Bearer auth (401)",
      "Zero-Trust Document Firewall: magic-byte, PDF JS, slot & injection checks (422)",
      "Server-canonical pricing & NPCI UPI 1.6 validation (no unsigned mode=02)",
      "HMAC-SHA256 approval tokens, 409 replay guard & permanent SOLD lock",
      "Automated PII redaction (Aadhaar/PAN/phone) + explicit TEST/DEMO tagging",
    ];
    secItems.forEach((item, i) => {
      slide.addText(`✓  ${item}`, {
        x: 0.9,
        y: 4.02 + i * 0.5,
        w: 5.38,
        h: 0.44,
        fontFace: FONT_SANS,
        fontSize: 10.6,
        color: LIGHT.ink,
      });
    });

    addCard(slide, {
      x: 6.8,
      y: 3.44,
      w: 5.88,
      h: 3.28,
      dark: false,
    });
    slide.addText("INDIAN COMPLIANCE & CONSUMER UTILITIES", {
      x: 7.05,
      y: 3.64,
      w: 5.3,
      h: 0.26,
      fontFace: FONT_MONO,
      fontSize: 9.5,
      bold: true,
      color: LIGHT.okInk,
      charSpacing: 1.3,
    });

    const extraItems = [
      "Vahan Car Kundli for Indian & BH plates + 1st/2nd/3rd owner timeline",
      "UPI QR within the ₹1L/day limit, bank-transfer details above it, QR PNG export",
      "Official PDF & PNG receipts citing MV Act 1988 Sec. 50/51/157 & Rule 61",
      "Dedicated 5th Receipt Tab for Broker, Buyer & Seller + Resend email",
      "English · हिन्दी · मराठी UI, RC Paper / Matte Dark themes & offline fallback",
    ];
    extraItems.forEach((item, i) => {
      slide.addText(`✓  ${item}`, {
        x: 7.05,
        y: 4.02 + i * 0.5,
        w: 5.38,
        h: 0.44,
        fontFace: FONT_SANS,
        fontSize: 10.6,
        color: LIGHT.ink,
      });
    });
  }

  // =========================================================================
  // SLIDE 10 — CLOSING / LIVE DEMO CTA (DARK · Matte Instrument Cluster)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    slide.background = { color: DARK.canvas };

    // Top 3pt Signal Ochre bar
    slide.addShape("rect", {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.055,
      fill: { color: DARK.accent },
      line: { color: DARK.accent, width: 0 },
    });

    // Centered Brand Logo
    const closeLogoH = 1.1;
    const closeLogoW = closeLogoH * LOGO_ASPECT;
    slide.addImage({
      path: LOGO_DARK,
      x: (13.333 - closeLogoW) / 2,
      y: 1.25,
      w: closeLogoW,
      h: closeLogoH,
    });

    // Signal Ochre horizon rule
    slide.addShape("rect", {
      x: (13.333 - 1.0) / 2,
      y: 2.58,
      w: 1.0,
      h: 0.045,
      fill: { color: DARK.accent },
      line: { color: DARK.accent, width: 0 },
    });

    // HSRP Verification Plate Summary
    addHsrpPlate(slide, {
      x: (13.333 - 6.4) / 2,
      y: 2.94,
      w: 6.4,
      h: 0.84,
      dark: true,
      plateText: "RC  ·  NOC  ·  ESCROW",
      rightLabel: "✓ CLEAR",
      rightTone: "ok",
      fontSize: 16.5,
    });

    // Closing Headline
    slide.addText("Safe Used-Car Deals Without the 15% Dealer Tax.", {
      x: 1.0,
      y: 4.18,
      w: 11.333,
      h: 0.62,
      align: "center",
      fontFace: FONT_SANS,
      fontSize: 27,
      bold: true,
      color: DARK.ink,
    });

    slide.addText(
      "Ready for live demo across all 5 cases, Document Firewall, Instant UPI QR, Official PDF/PNG Receipts & 51/51 verified tests.",
      {
        x: 1.5,
        y: 4.86,
        w: 10.333,
        h: 0.44,
        align: "center",
        fontFace: FONT_SANS,
        fontSize: 13.2,
        color: DARK.secondary,
      }
    );

    // Three clean info blocks at bottom
    const links = [
      { k: "GITHUB REPOSITORY", v: "github.com/VIHAR2212/gaadiclear-inferathon" },
      { k: "AI ENGINE", v: "Superlinked SIE Serverless (8+ Models)" },
      { k: "LICENSE", v: "Apache 2.0 · Open Source" },
    ];
    links.forEach((l, i) => {
      const lx = 0.75 + i * 4.02;
      addCard(slide, {
        x: lx,
        y: 5.72,
        w: 3.78,
        h: 0.92,
        dark: true,
        fill: DARK.surface,
        borderColor: DARK.border,
      });
      slide.addText(l.k, {
        x: lx + 0.2,
        y: 5.84,
        w: 3.38,
        h: 0.22,
        fontFace: FONT_MONO,
        fontSize: 8.5,
        bold: true,
        color: DARK.accent,
        charSpacing: 1.2,
      });
      slide.addText(l.v, {
        x: lx + 0.2,
        y: 6.12,
        w: 3.38,
        h: 0.36,
        fontFace: FONT_SANS,
        fontSize: 10.8,
        bold: true,
        color: DARK.ink,
      });
    });

    slide.addText("10 / 10", {
      x: 11.4,
      y: 7.04,
      w: 1.28,
      h: 0.28,
      align: "right",
      fontFace: FONT_MONO,
      fontSize: 9.5,
      bold: true,
      color: DARK.muted,
    });
  }

  await pptx.writeFile({ fileName: OUTPUT_PPTX });
  const stat = fs.statSync(OUTPUT_PPTX);
  console.log(`Generated ${OUTPUT_PPTX} (${Math.round(stat.size / 1024)} KB, ${TOTAL_SLIDES} slides)`);
}

generateDeck().catch((err) => {
  console.error("Failed to generate pitch deck:", err);
  process.exit(1);
});
