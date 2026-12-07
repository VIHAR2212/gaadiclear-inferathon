import path from "path";
import fs from "fs";
import PptxGenJS from "pptxgenjs";

const ROOT = process.cwd();
const LOGO_LIGHT = path.join(ROOT, "public/brand/gaadiclear-logo-light.png");
const LOGO_DARK = path.join(ROOT, "public/brand/gaadiclear-logo-dark.png");
const CAR_LOGOS_DIR = path.join(ROOT, "public/car-logos");
const OUTPUT_PPTX = path.join(ROOT, "public/GaadiClear-Pitch-Deck.pptx");

// Exact GaadiClear Pitch Deck Design Tokens
const LIGHT = {
  canvas: "EAE5DC",
  surface: "FFFFFF",
  subtle: "F4F0E8",
  strip: "F7F4EE",
  border: "D8D2C5",
  borderStrong: "BFB8A8",
  ink: "141413",
  secondary: "4F4D47",
  muted: "6E6B63",
  accent: "EA580C",
  accentSoft: "FFF1E8",
  accentBorder: "F7C5A8",
  okInk: "059669",
  okBg: "E8F8F0",
  warnInk: "B45309",
  warnBg: "FEF3C7",
  dangerInk: "B91C1C",
  dangerBg: "FEE2E2",
  hsrpBlue: "0038A8",
  anchorBg: "141413",
  anchorInk: "F5F4F0",
  anchorMuted: "A3A096",
};

const DARK = {
  canvas: "0F0F0F",
  surface: "1A1A19",
  subtle: "222220",
  strip: "141413",
  border: "2C2B28",
  borderStrong: "43413C",
  ink: "F5F4F0",
  secondary: "B7B4AC",
  muted: "8E8B82",
  accent: "EA580C",
  accentBright: "F97316",
  accentSoft: "2A170D",
  accentBorder: "5C2D14",
  okInk: "10B981",
  okBg: "0F261D",
  warnInk: "F59E0B",
  warnBg: "291F0F",
  dangerInk: "F87171",
  dangerBg: "2B1515",
  hsrpBlue: "1D4ED8",
  anchorBg: "1F1E1C",
  anchorInk: "F5F4F0",
  anchorMuted: "A3A096",
};

const FONT_SANS = "Plus Jakarta Sans";
const FONT_MONO = "IBM Plex Mono";
const TOTAL_SLIDES = 7;

// Brand logo natural aspect ratio (555 / 180 = 3.0833)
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
  opts: {
    dark: boolean;
    pageNum: number;
    kicker: string;
    headline?: string;
    subtitle?: string;
    headlineFontSize?: number;
  }
) {
  const t = getTheme(opts.dark);
  slide.background = { color: t.canvas };

  if (opts.dark) {
    slide.addShape("rect", {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.05,
      fill: { color: DARK.accent },
      line: { color: DARK.accent, width: 0 },
    });
  }

  // Top-left eyebrow bar + kicker
  slide.addShape("rect", {
    x: 0.6,
    y: 0.36,
    w: 0.34,
    h: 0.04,
    fill: { color: opts.dark ? DARK.accentBright : LIGHT.accent },
    line: { color: opts.dark ? DARK.accentBright : LIGHT.accent, width: 0 },
  });
  slide.addText(opts.kicker.toUpperCase(), {
    x: 1.04,
    y: 0.25,
    w: 7.4,
    h: 0.26,
    fontFace: FONT_MONO,
    fontSize: 9.2,
    bold: true,
    color: opts.dark ? DARK.accentBright : LIGHT.accent,
    charSpacing: 1.5,
  });

  // Top-right crisp GaadiClear logo
  const logoH = 0.36;
  const logoW = logoH * LOGO_ASPECT;
  slide.addImage({
    path: opts.dark ? LOGO_DARK : LOGO_LIGHT,
    x: 13.333 - 0.6 - logoW,
    y: 0.24,
    w: logoW,
    h: logoH,
  });

  if (opts.headline) {
    slide.addText(opts.headline, {
      x: 0.6,
      y: 0.62,
      w: 12.1,
      h: 0.5,
      fontFace: FONT_SANS,
      fontSize: opts.headlineFontSize ?? 22.5,
      bold: true,
      color: t.ink,
    });
  }

  if (opts.subtitle) {
    slide.addText(opts.subtitle, {
      x: 0.6,
      y: 1.12,
      w: 12.0,
      h: 0.34,
      fontFace: FONT_SANS,
      fontSize: 11.2,
      color: t.secondary,
    });
  }

  // Clean bottom hairline + footer
  slide.addShape("line", {
    x: 0.6,
    y: 6.98,
    w: 12.133,
    h: 0,
    line: { color: t.border, width: 0.75 },
  });

  slide.addText(
    "GaadiClear  ·  Used-Car RTO Verification & Escrow Agent  ·  Infer-a-Thon Track 1",
    {
      x: 0.6,
      y: 7.06,
      w: 9.8,
      h: 0.26,
      fontFace: FONT_SANS,
      fontSize: 8.8,
      color: t.muted,
    }
  );

  slide.addText(`${String(opts.pageNum).padStart(2, "0")} / 0${TOTAL_SLIDES}`, {
    x: 11.4,
    y: 7.06,
    w: 1.333,
    h: 0.26,
    align: "right",
    fontFace: FONT_MONO,
    fontSize: 9.2,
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
  const stripW = Math.max(0.34, Math.min(0.54, opts.h * 0.68));
  const rightW = opts.rightLabel ? Math.min(1.55, opts.w * 0.28) : 0;

  slide.addShape("roundRect", {
    x: opts.x,
    y: opts.y,
    w: opts.w,
    h: opts.h,
    rectRadius: 0.12,
    fill: { color: opts.dark ? DARK.surface : LIGHT.surface },
    line: { color: t.borderStrong, width: 1.1 },
  });

  slide.addShape("rect", {
    x: opts.x + 0.015,
    y: opts.y + 0.015,
    w: stripW,
    h: opts.h - 0.03,
    fill: { color: t.hsrpBlue },
    line: { color: t.hsrpBlue, width: 0 },
  });

  const dotSize = Math.min(0.1, opts.h * 0.17);
  slide.addShape("ellipse", {
    x: opts.x + 0.015 + (stripW - dotSize) / 2,
    y: opts.y + opts.h * 0.18,
    w: dotSize,
    h: dotSize,
    fill: { color: t.hsrpBlue },
    line: { color: "FFFFFF", width: 0.8 },
  });
  slide.addText("IND", {
    x: opts.x + 0.015,
    y: opts.y + opts.h * 0.48,
    w: stripW,
    h: opts.h * 0.4,
    align: "center",
    valign: "middle",
    fontFace: FONT_MONO,
    fontSize: opts.h < 0.42 ? 5.8 : 7.5,
    bold: true,
    color: "FFFFFF",
  });

  slide.addText(opts.plateText, {
    x: opts.x + stripW + 0.08,
    y: opts.y,
    w: opts.w - stripW - rightW - 0.16,
    h: opts.h,
    align: opts.rightLabel ? "center" : "left",
    valign: "middle",
    fontFace: FONT_MONO,
    fontSize: opts.fontSize ?? 14,
    bold: true,
    charSpacing: opts.h < 0.42 ? 0.6 : 1.6,
    color: t.ink,
  });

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
        ? opts.dark
          ? DARK.accentBright
          : LIGHT.accent
        : t.okInk;

    slide.addShape("rect", {
      x: opts.x + opts.w - rightW - 0.015,
      y: opts.y + 0.015,
      w: rightW,
      h: opts.h - 0.03,
      fill: { color: toneBg },
      line: { color: t.border, width: 0.7 },
    });

    slide.addText(opts.rightLabel, {
      x: opts.x + opts.w - rightW - 0.015,
      y: opts.y,
      w: rightW,
      h: opts.h,
      align: "center",
      valign: "middle",
      fontFace: FONT_MONO,
      fontSize: 9.8,
      bold: true,
      charSpacing: 1.0,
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
    line: { color: opts.borderColor ?? t.border, width: 0.9 },
  });
  if (opts.topAccentColor) {
    slide.addShape("rect", {
      x: opts.x + 0.06,
      y: opts.y + 0.01,
      w: opts.w - 0.12,
      h: 0.04,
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
    fontSize?: number;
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
      ? opts.dark
        ? DARK.accentBright
        : LIGHT.accent
      : t.secondary;

  slide.addShape("roundRect", {
    x: opts.x,
    y: opts.y,
    w: opts.w,
    h: opts.h,
    rectRadius: 0.12,
    fill: { color: bg },
    line: { color: bg, width: 0 },
  });
  slide.addText(opts.text, {
    x: opts.x + 0.04,
    y: opts.y,
    w: opts.w - 0.08,
    h: opts.h,
    align: "center",
    valign: "middle",
    fontFace: FONT_SANS,
    fontSize: opts.fontSize ?? 8.8,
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
  pptx.title = "GaadiClear — 7-Slide Pitch Deck";

  // =========================================================================
  // SLIDE 1 (01 / 07) — COVER (Dark #0F0F0F)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    slide.background = { color: DARK.canvas };

    slide.addShape("rect", {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.055,
      fill: { color: DARK.accent },
      line: { color: DARK.accent, width: 0 },
    });

    slide.addText("INFER-A-THON  ·  TRACK 1: AGENTIC BUSINESSES IN INDIA", {
      x: 0.65,
      y: 0.36,
      w: 8.2,
      h: 0.28,
      fontFace: FONT_MONO,
      fontSize: 9.5,
      bold: true,
      charSpacing: 1.6,
      color: DARK.accentBright,
    });

    slide.addText("SUPERLINKED SIE SERVERLESS", {
      x: 9.2,
      y: 0.36,
      w: 3.48,
      h: 0.28,
      align: "right",
      fontFace: FONT_MONO,
      fontSize: 9.5,
      bold: true,
      charSpacing: 1.5,
      color: DARK.muted,
    });

    slide.addShape("line", {
      x: 0.65,
      y: 0.72,
      w: 12.033,
      h: 0,
      line: { color: DARK.border, width: 0.75 },
    });

    // Centered Hero Logo (includes car roofline silhouette + गाड़ी Clear wordmark)
    const heroLogoH = 1.24;
    const heroLogoW = heroLogoH * LOGO_ASPECT;
    slide.addImage({
      path: LOGO_DARK,
      x: (13.333 - heroLogoW) / 2,
      y: 1.24,
      w: heroLogoW,
      h: heroLogoH,
    });

    slide.addShape("rect", {
      x: (13.333 - 1.15) / 2,
      y: 2.66,
      w: 1.15,
      h: 0.045,
      fill: { color: DARK.accent },
      line: { color: DARK.accent, width: 0 },
    });

    // Iconic Indian HSRP License Plate Graphic
    addHsrpPlate(slide, {
      x: (13.333 - 5.9) / 2,
      y: 2.98,
      w: 5.9,
      h: 0.78,
      dark: true,
      plateText: "MH 12 AB 4589",
      rightLabel: "✓ CLEAR",
      rightTone: "ok",
      fontSize: 18.5,
    });

    slide.addText("Used-Car RTO Verification & Guardrail-Protected Escrow", {
      x: 0.9,
      y: 4.12,
      w: 11.533,
      h: 0.56,
      align: "center",
      fontFace: FONT_SANS,
      fontSize: 25,
      bold: true,
      color: DARK.ink,
    });

    slide.addText(
      "Turning messy WhatsApp RC photos, bank Form 35 NOC PDFs, UPI screenshots & Marathi/Hindi voice notes into verified instant UPI QR & escrow payouts.",
      {
        x: 1.65,
        y: 4.74,
        w: 10.033,
        h: 0.64,
        align: "center",
        fontFace: FONT_SANS,
        fontSize: 13,
        italic: true,
        color: DARK.secondary,
      }
    );

    // Bottom 4-column metric bar
    slide.addShape("line", {
      x: 0.65,
      y: 6.08,
      w: 12.033,
      h: 0,
      line: { color: DARK.border, width: 0.75 },
    });

    const footerStats = [
      { label: "AI BACKBONE", value: "9 Specialist SIE Models" },
      { label: "PAYMENTS & PROOF", value: "Razorpay Escrow · NPCI UPI QR" },
      { label: "COMPLIANCE", value: "MV Act 1988 · Rule 61" },
      { label: "VERIFICATION", value: "51/51 Automated Tests" },
    ];
    footerStats.forEach((st, idx) => {
      const fx = 0.65 + idx * 3.04;
      slide.addText(st.label, {
        x: fx,
        y: 6.22,
        w: 2.9,
        h: 0.22,
        fontFace: FONT_MONO,
        fontSize: 8.4,
        color: DARK.muted,
        charSpacing: 1.1,
      });
      slide.addText(st.value, {
        x: fx,
        y: 6.46,
        w: 2.9,
        h: 0.28,
        fontFace: FONT_SANS,
        fontSize: 11,
        bold: true,
        color: DARK.ink,
      });
    });

    slide.addShape("line", {
      x: 0.65,
      y: 6.96,
      w: 12.033,
      h: 0,
      line: { color: DARK.border, width: 0.6 },
    });
    slide.addText(
      "GaadiClear  ·  Used-Car RTO Verification & Escrow Agent  ·  Infer-a-Thon Track 1",
      {
        x: 0.65,
        y: 7.04,
        w: 9.8,
        h: 0.26,
        fontFace: FONT_SANS,
        fontSize: 8.8,
        color: DARK.muted,
      }
    );
    slide.addText("01 / 07", {
      x: 11.4,
      y: 7.04,
      w: 1.283,
      h: 0.26,
      align: "right",
      fontFace: FONT_MONO,
      fontSize: 9.2,
      bold: true,
      color: DARK.muted,
    });
  }

  // =========================================================================
  // SLIDE 2 (02 / 07) — THE PROBLEM & INDIAN USED-CAR SCAM NUMBERS (Light #EAE5DC)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: false,
      pageNum: 2,
      kicker: "01 · The Problem & Scam Reality",
      headline: "India’s Used-Car Market Runs on Unverified WhatsApp Chats",
      headlineFontSize: 22.5,
    });

    // Top Strip: 3 Verified Indian Used-Car Scam Statistics
    const scamStats = [
      {
        metric: "60%+ Unorganized Deals",
        body: "Over 60% of India’s ₹3.2 Lakh Cr used-car transactions happen peer-to-peer over WhatsApp with zero RTO compliance checks.",
        accent: LIGHT.accent,
      },
      {
        metric: "3.31 Cr Unpaid Challans (64.1%)",
        body: "₹5,714 Crore in pending traffic e-challans sit on Indian vehicles nationally—passing ₹2,000–₹50,000+ hidden fines to buyers.",
        accent: LIGHT.dangerInk,
      },
      {
        metric: "5 Primary RTO Scam Vectors",
        body: "Hidden Active Bank Loans (₹4L–₹10L+ SARFAESI vehicle seizure risk), Ghost Challans, Forged RCs, Chassis Cloning & Lapsed Insurance/PUC.",
        accent: LIGHT.warnInk,
      },
    ];

    scamStats.forEach((st, idx) => {
      const sx = 0.6 + idx * 4.11;
      addCard(slide, {
        x: sx,
        y: 1.26,
        w: 3.91,
        h: 1.38,
        dark: false,
        fill: LIGHT.surface,
        borderColor: LIGHT.borderStrong,
        topAccentColor: st.accent,
      });

      slide.addText(st.metric, {
        x: sx + 0.18,
        y: 1.4,
        w: 3.55,
        h: 0.34,
        fontFace: FONT_SANS,
        fontSize: 13.5,
        bold: true,
        color: st.accent,
      });

      slide.addText(st.body, {
        x: sx + 0.18,
        y: 1.76,
        w: 3.55,
        h: 0.8,
        fontFace: FONT_SANS,
        fontSize: 9.6,
        color: LIGHT.secondary,
        valign: "top",
      });
    });

    // Middle: 3 Preserved Problem Cards
    const problems = [
      {
        num: "01",
        tag: "HIGHEST LOSS RISK",
        tone: "danger" as const,
        title: "Hidden Bank Loans (Hypothecation)",
        body: "Buyers transfer ₹4L–₹10L without verifying if an ICICI/HDFC/SBI bank loan still sits on the RC or if a genuine Form 35 NOC exists under MV Rule 61.",
        evidence: "Result: RTO blocks transfer; bank repossesses car.",
      },
      {
        num: "02",
        tag: "UNSTRUCTURED DATA",
        tone: "warn" as const,
        title: "Messy Vernacular Evidence",
        body: "Real deals mix RC smart card photos, handwritten bech-nama slips, Parivahan e-challan PDFs, UPI screenshots, and Marathi/Hindi voice notes (“2021 chi silver City”).",
        evidence: "Result: Unpaid challans & wrong vehicle matches slip through.",
      },
      {
        num: "03",
        tag: "TRUST DEFICIT",
        tone: "accent" as const,
        title: "UPI Disputes & Zero Audit Trail",
        body: "Third-party UPI tokens arrive from relatives’ accounts, sellers push for off-platform cash without NOC, and disputes lack tamper-proof records.",
        evidence: "Result: Buyers & brokers lose money with no legal proof.",
      },
    ];

    problems.forEach((p, idx) => {
      const cx = 0.6 + idx * 4.11;
      addCard(slide, {
        x: cx,
        y: 2.82,
        w: 3.91,
        h: 2.86,
        dark: false,
      });

      slide.addText(p.num, {
        x: cx + 0.2,
        y: 2.96,
        w: 0.52,
        h: 0.3,
        fontFace: FONT_MONO,
        fontSize: 14,
        bold: true,
        color: LIGHT.accent,
      });

      addStatusBadge(slide, {
        x: cx + 1.98,
        y: 2.98,
        w: 1.72,
        h: 0.26,
        text: p.tag,
        tone: p.tone,
        dark: false,
        fontSize: 8.2,
      });

      slide.addText(p.title, {
        x: cx + 0.2,
        y: 3.36,
        w: 3.52,
        h: 0.44,
        fontFace: FONT_SANS,
        fontSize: 13.5,
        bold: true,
        color: LIGHT.ink,
      });

      slide.addText(p.body, {
        x: cx + 0.2,
        y: 3.84,
        w: 3.52,
        h: 1.15,
        fontFace: FONT_SANS,
        fontSize: 10.2,
        color: LIGHT.secondary,
        valign: "top",
      });

      slide.addShape("line", {
        x: cx + 0.2,
        y: 5.04,
        w: 3.52,
        h: 0,
        line: { color: LIGHT.border, width: 0.7 },
      });

      slide.addText(p.evidence, {
        x: cx + 0.2,
        y: 5.14,
        w: 3.52,
        h: 0.44,
        fontFace: FONT_SANS,
        fontSize: 9.8,
        bold: true,
        color: LIGHT.ink,
      });
    });

    // Bottom Dark Banner: THE MARKET GAP
    addCard(slide, {
      x: 0.6,
      y: 5.86,
      w: 12.133,
      h: 0.94,
      dark: true,
      fill: LIGHT.anchorBg,
      borderColor: LIGHT.anchorBg,
      topAccentColor: LIGHT.accent,
    });

    slide.addText("THE MARKET GAP", {
      x: 0.84,
      y: 6.0,
      w: 2.4,
      h: 0.22,
      fontFace: FONT_MONO,
      fontSize: 8.8,
      bold: true,
      charSpacing: 1.3,
      color: DARK.accentBright,
    });

    slide.addText(
      "Cars24 & Spinny charge 8–15% dealer margins via rigid web forms. Zero consumer agents audit Indian WhatsApp deal streams, enforce Rule 61 NOC gates, and protect peer-to-peer escrow payouts.",
      {
        x: 0.84,
        y: 6.24,
        w: 11.65,
        h: 0.46,
        fontFace: FONT_SANS,
        fontSize: 11.4,
        color: LIGHT.anchorInk,
      }
    );
  }

  // =========================================================================
  // SLIDE 3 (03 / 07) — SOLUTION & RC INSTRUMENT-CLUSTER EXPERIENCE (Light #EAE5DC)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: false,
      pageNum: 3,
      kicker: "02 · The Solution & Product Experience",
      headline: "RC Smart-Card Precision: Guided 4-Step Deal Room",
      subtitle:
        "No overcrowded dashboard—GaadiClear walks buyers, sellers, and brokers through one crisp decision per step in English, हिन्दी, or मराठी.",
    });

    const steps = [
      {
        kicker: "STEP 01 · 1 RTO CHECK",
        body: "Instant Vahan Car Kundli (20+ luxury & mass-market brands), 1st/2nd/3rd owner timeline & 5 mandatory gates (RC/Chassis, Loan NOC, Challans & UPI, Insurance, PUC).",
        badge: "Blocks unsafe deals early",
        tone: "accent" as const,
      },
      {
        kicker: "STEP 02 · 2 SENT PAPERS",
        body: "Reads RC photos, Form 35 PDFs, UPI slips & Marathi/Hindi voice notes into clean 2×2 factual cards; cross-matches chassis last-5 & financier against Vahan 2FA.",
        badge: "Zero guesswork on docs",
        tone: "neutral" as const,
      },
      {
        kicker: "STEP 03 · 3 GUARDED CHAT",
        body: "Auto-drafts polite EN / HI / MR updates with audio playback; Qwen3Guard blocks threats, abuse & off-platform cash coercion and rewrites to Formal Escrow Notices.",
        badge: "Compliant bilingual comms",
        tone: "warn" as const,
      },
      {
        kicker: "STEP 04 · 4 SAFE PAY",
        body: "Escrow-first lock (Agreed Price − Token − Unpaid Challans), auto-release UTR payout on 5/5 green checks, instant Buyer refund option, vector PDF & email receipt.",
        badge: "Auto-release UTR · PDF proof",
        tone: "ok" as const,
      },
    ];

    steps.forEach((st, idx) => {
      const sx = 0.6 + idx * 3.08;
      addCard(slide, {
        x: sx,
        y: 1.64,
        w: 2.89,
        h: 2.74,
        dark: false,
        topAccentColor:
          st.tone === "accent"
            ? LIGHT.accent
            : st.tone === "ok"
            ? LIGHT.okInk
            : st.tone === "warn"
            ? LIGHT.warnInk
            : LIGHT.borderStrong,
      });

      slide.addText(st.kicker, {
        x: sx + 0.18,
        y: 1.82,
        w: 2.54,
        h: 0.28,
        fontFace: FONT_MONO,
        fontSize: 9.2,
        bold: true,
        color: st.tone === "ok" ? LIGHT.okInk : LIGHT.accent,
        charSpacing: 0.8,
      });

      slide.addText(st.body, {
        x: sx + 0.18,
        y: 2.16,
        w: 2.54,
        h: 1.66,
        fontFace: FONT_SANS,
        fontSize: 10,
        color: LIGHT.secondary,
        valign: "top",
      });

      addStatusBadge(slide, {
        x: sx + 0.18,
        y: 3.92,
        w: 2.54,
        h: 0.3,
        text: st.badge,
        tone: st.tone,
        dark: false,
        fontSize: 8.6,
      });
    });

    // Bottom Dark RC Instrument Cluster Visual Strip
    addCard(slide, {
      x: 0.6,
      y: 4.56,
      w: 12.133,
      h: 2.24,
      dark: true,
      fill: DARK.strip,
      borderColor: DARK.borderStrong,
      topAccentColor: DARK.accent,
    });

    // Left sub-panel: Dark RC Smart Card
    addCard(slide, {
      x: 0.82,
      y: 4.78,
      w: 3.72,
      h: 1.82,
      dark: true,
      fill: DARK.anchorBg,
      borderColor: DARK.borderStrong,
    });

    addContainedPng(slide, path.join(CAR_LOGOS_DIR, "tata.png"), {
      x: 0.98,
      y: 4.92,
      w: 0.38,
      h: 0.28,
    });

    slide.addText("Tata Nexon XZ+ · 2022", {
      x: 1.44,
      y: 4.9,
      w: 2.1,
      h: 0.3,
      fontFace: FONT_SANS,
      fontSize: 12,
      bold: true,
      color: DARK.ink,
    });

    addStatusBadge(slide, {
      x: 3.6,
      y: 4.92,
      w: 0.8,
      h: 0.24,
      text: "Locked",
      tone: "danger",
      dark: true,
      fontSize: 8,
    });

    addHsrpPlate(slide, {
      x: 0.98,
      y: 5.34,
      w: 3.4,
      h: 0.44,
      dark: true,
      plateText: "MH 02 EX 9012",
      rightLabel: "2FA OK",
      rightTone: "ok",
      fontSize: 11.5,
    });

    slide.addText("Chassis …01244  ·  ICICI Bank", {
      x: 0.98,
      y: 5.9,
      w: 2.1,
      h: 0.24,
      fontFace: FONT_MONO,
      fontSize: 8.4,
      color: DARK.anchorMuted,
    });

    slide.addText("Balance ₹4,20,000", {
      x: 2.95,
      y: 5.88,
      w: 1.43,
      h: 0.26,
      align: "right",
      fontFace: FONT_MONO,
      fontSize: 9.6,
      bold: true,
      color: DARK.ink,
    });

    slide.addText("RC Smart-Card Telemetry · Vahan + Paper 2FA", {
      x: 0.98,
      y: 6.22,
      w: 3.4,
      h: 0.24,
      fontFace: FONT_MONO,
      fontSize: 8,
      color: DARK.muted,
    });

    // Middle sub-panel: 5-Row Compliance Summary
    const complianceRows = [
      { label: "1. Chassis & RC OK", status: "OK", tone: "ok" as const },
      { label: "2. Loan NOC Rule 61 Gate", status: "LOCKED", tone: "danger" as const },
      { label: "3. Fines & UPI Auto-Cut", status: "OK", tone: "ok" as const },
      { label: "4. Insurance Expiry Check", status: "ACTIVE", tone: "warn" as const },
      { label: "5. PUC Expiry Check", status: "ACTIVE", tone: "warn" as const },
    ];

    addCard(slide, {
      x: 4.74,
      y: 4.78,
      w: 4.18,
      h: 1.82,
      dark: true,
      fill: DARK.surface,
      borderColor: DARK.border,
    });

    complianceRows.forEach((row, rIdx) => {
      const ry = 4.86 + rIdx * 0.34;
      if (rIdx > 0) {
        slide.addShape("line", {
          x: 4.88,
          y: ry - 0.03,
          w: 3.9,
          h: 0,
          line: { color: DARK.border, width: 0.5 },
        });
      }
      slide.addText(row.label, {
        x: 4.9,
        y: ry,
        w: 2.9,
        h: 0.26,
        valign: "middle",
        fontFace: FONT_SANS,
        fontSize: 9.8,
        bold: true,
        color: DARK.ink,
      });
      addStatusBadge(slide, {
        x: 7.9,
        y: ry + 0.02,
        w: 0.88,
        h: 0.22,
        text: row.status,
        tone: row.tone,
        dark: true,
        fontSize: 7.5,
      });
    });

    // Right sub-panel: Instant Rule Re-Evaluation
    addCard(slide, {
      x: 9.12,
      y: 4.78,
      w: 3.4,
      h: 1.82,
      dark: true,
      fill: DARK.okBg,
      borderColor: "1E4A36",
    });

    slide.addText("INSTANT RULE RE-EVALUATION", {
      x: 9.3,
      y: 4.92,
      w: 3.04,
      h: 0.24,
      fontFace: FONT_MONO,
      fontSize: 8.4,
      bold: true,
      charSpacing: 1.0,
      color: DARK.okInk,
    });

    slide.addText(
      "Upload Form 35 NOC → LightOnOCR parses closure → DeBERTa-v3 clears Rule 61 → Status flips Locked → ✓ Safe in real time.",
      {
        x: 9.3,
        y: 5.24,
        w: 3.04,
        h: 1.2,
        fontFace: FONT_SANS,
        fontSize: 10.2,
        color: DARK.ink,
        valign: "top",
      }
    );
  }

  // =========================================================================
  // SLIDE 4 (04 / 07) — SUPERLINKED SIE 9-MODEL PIPELINE & GATES (Dark #0F0F0F)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: true,
      pageNum: 4,
      kicker: "03 · AI Architecture & Deterministic Gates",
      headline: "9 Superlinked SIE Models + Hard Rule Gates Decide When Money Moves",
      headlineFontSize: 21,
      subtitle:
        "All inference routes live through api.superlinked.com/v1 across EXTRACT, ENCODE, SCORE, and GUARD—while deterministic code enforces MV Rule 61.",
    });

    // Left Column (4 stacked cards covering all 9 Superlinked SIE Serverless models)
    const sieGroups = [
      {
        stage: "EXTRACT · OCR & PDF",
        color: DARK.accentBright,
        slugs: "zai-org/GLM-OCR   ·   lightonai/LightOnOCR-2-1B",
        desc: "GLM-OCR reads RC cards, UPI slips & handwritten notes; LightOnOCR-2-1B parses Form 35 NOC, e-Challan, Insurance & PUC PDFs.",
      },
      {
        stage: "EXTRACT · VOICE & PII",
        color: DARK.accentBright,
        slugs: "openai/whisper-large-v3-turbo   ·   numind/NuNER_Zero-span",
        desc: "Whisper transcribes Marathi/Hindi/English WhatsApp voice notes; NuNER_Zero-span detects and redacts Aadhaar, PAN & phone PII.",
      },
      {
        stage: "EXTRACT & ENCODE",
        color: "60A5FA",
        slugs: "Qwen/Qwen3.8-27B-FP8   ·   Snowflake/snowflake-arctic-embed-l-v2.0",
        desc: "Qwen3.8-27B-FP8 structures typed deal JSON & escrow math; arctic-embed-l-v2.0 runs /v1/embeddings semantic vehicle matching.",
      },
      {
        stage: "SCORE & GUARD",
        color: DARK.okInk,
        slugs: "Qwen/Qwen3-Reranker-4B  ·  deberta-v3-large-zeroshot-v2.0  ·  Qwen/Qwen3Guard-Gen-4B",
        desc: "Reranker + MoritzLaurer/deberta-v3-large-zeroshot-v2.0 verify Rule 61 compliance; Qwen3Guard-Gen-4B blocks threats & PDF prompt-injection.",
      },
    ];

    sieGroups.forEach((grp, idx) => {
      const gy = 1.62 + idx * 1.3;
      addCard(slide, {
        x: 0.6,
        y: gy,
        w: 7.36,
        h: 1.18,
        dark: true,
        fill: DARK.surface,
        borderColor: DARK.border,
      });

      slide.addText(grp.stage, {
        x: 0.8,
        y: gy + 0.1,
        w: 3.4,
        h: 0.22,
        fontFace: FONT_MONO,
        fontSize: 8.4,
        bold: true,
        charSpacing: 1.2,
        color: grp.color,
      });

      slide.addText(grp.slugs, {
        x: 0.8,
        y: gy + 0.34,
        w: 6.96,
        h: 0.28,
        fontFace: FONT_MONO,
        fontSize: 9.4,
        bold: true,
        color: DARK.ink,
      });

      slide.addText(grp.desc, {
        x: 0.8,
        y: gy + 0.66,
        w: 6.96,
        h: 0.44,
        fontFace: FONT_SANS,
        fontSize: 9.6,
        color: DARK.secondary,
        valign: "top",
      });
    });

    // Right Column: 3 Non-Negotiable Deterministic Gates
    const gates = [
      {
        badge: "HARD LOCK · RULE 61",
        tone: "danger" as const,
        topColor: DARK.dangerInk,
        title: "Bank Loan & Form 35 NOC Gate",
        rule: "active_on_rc && !form_35_noc_verified → payout_unlocked = false",
        desc: "Seller voice claims (“loan closed, trust me”) are rejected without verified OCR proof.",
      },
      {
        badge: "AMBIGUITY · < 0.75",
        tone: "warn" as const,
        topColor: DARK.warnInk,
        title: "Never-Guess Confidence Gate",
        rule: "match_confidence < 0.75 || unknown_upi_sender → NEEDS_CLARIFICATION",
        desc: "Pauses for written Buyer/Broker confirmation instead of hallucinating payout amounts.",
      },
      {
        badge: "SAFETY · QWEN3GUARD",
        tone: "ok" as const,
        topColor: DARK.okInk,
        title: "Multilingual Anti-Bypass & Firewall Gate",
        rule: "threat || abuse || off_platform_cash || bad_pdf → BLOCK & REWRITE",
        desc: "Blocks threats/abuse across EN/HI/MR, stops cash coercion, and rejects malicious PDFs or wrong-car uploads.",
      },
    ];

    gates.forEach((g, idx) => {
      const gy = 1.62 + idx * 1.74;
      addCard(slide, {
        x: 8.16,
        y: gy,
        w: 4.573,
        h: 1.62,
        dark: true,
        fill: DARK.surface,
        borderColor: DARK.borderStrong,
        topAccentColor: g.topColor,
      });

      addStatusBadge(slide, {
        x: 8.34,
        y: gy + 0.14,
        w: 1.9,
        h: 0.24,
        text: g.badge,
        tone: g.tone,
        dark: true,
        fontSize: 7.8,
      });

      slide.addText(g.title, {
        x: 8.34,
        y: gy + 0.43,
        w: 4.2,
        h: 0.28,
        fontFace: FONT_SANS,
        fontSize: 12,
        bold: true,
        color: DARK.ink,
      });

      addCard(slide, {
        x: 8.34,
        y: gy + 0.74,
        w: 4.2,
        h: 0.36,
        dark: true,
        fill: DARK.strip,
        borderColor: DARK.border,
      });

      slide.addText(g.rule, {
        x: 8.42,
        y: gy + 0.76,
        w: 4.04,
        h: 0.32,
        valign: "middle",
        fontFace: FONT_MONO,
        fontSize: 7.6,
        bold: true,
        color: DARK.ink,
      });

      slide.addText(g.desc, {
        x: 8.34,
        y: gy + 1.15,
        w: 4.2,
        h: 0.4,
        fontFace: FONT_SANS,
        fontSize: 9.1,
        color: DARK.secondary,
        valign: "top",
      });
    });
  }

  // =========================================================================
  // SLIDE 5 (05 / 07) — TECH STACK & END-TO-END API / ESCROW WORKFLOW (Light #EAE5DC)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: false,
      pageNum: 5,
      kicker: "04 · Tech Stack & System Workflow",
      headline: "Full-Stack Architecture & Escrow-First Deal Workflow",
      headlineFontSize: 22.5,
    });

    // Left Card: Production Tech Stack
    addCard(slide, {
      x: 0.6,
      y: 1.32,
      w: 5.88,
      h: 5.48,
      dark: false,
      topAccentColor: LIGHT.accent,
    });

    slide.addText("PRODUCTION TECH STACK", {
      x: 0.82,
      y: 1.48,
      w: 4.5,
      h: 0.24,
      fontFace: FONT_MONO,
      fontSize: 9.2,
      bold: true,
      charSpacing: 1.3,
      color: LIGHT.accent,
    });

    const stackRows = [
      {
        label: "Frontend & UI",
        detail:
          "Next.js (App Router), React, TypeScript, Tailwind CSS, HTML5 Canvas (Dark #0F0F0F + Warm #EAE5DC themes, EN/HI/MR switcher, 10-char Share Code portals for Broker, Buyer & Seller).",
      },
      {
        label: "Backend & Security",
        detail:
          "Next.js Stateless REST APIs (15+ hardened endpoints), Node.js crypto HMAC-SHA256 signed state tokens & receipts, Zero-Trust Magic-Byte & PDF Firewall.",
      },
      {
        label: "AI Engine",
        detail:
          "Superlinked Inference Engine (SIE) Serverless (api.superlinked.com/v1) running 9 specialist open models + live health diagnostics.",
      },
      {
        label: "Database & Auth",
        detail:
          "Supabase PostgreSQL + Supabase Auth (Bearer token verification, Role-Based Access Control, JSONB verified_docs, case_receipts & append-only case_audit_logs).",
      },
      {
        label: "Payments & Comms",
        detail:
          "Razorpay Orders & Checkout (pay_...), Live Razorpay Refunds API (rfnd_...), NPCI UPI QR, Two-Leg UTR Ledger, Resend Email & WhatsApp (wa.me).",
      },
      {
        label: "Hosting & QA",
        detail:
          "Vercel CI/CD + 51/51 Automated Security, Rule-Compliance & API Tests.",
      },
    ];

    stackRows.forEach((row, idx) => {
      const ry = 1.82 + idx * 0.8;
      if (idx > 0) {
        slide.addShape("line", {
          x: 0.82,
          y: ry - 0.06,
          w: 5.44,
          h: 0,
          line: { color: LIGHT.border, width: 0.6 },
        });
      }
      slide.addText(row.label, {
        x: 0.82,
        y: ry,
        w: 1.6,
        h: 0.26,
        fontFace: FONT_SANS,
        fontSize: 10.2,
        bold: true,
        color: LIGHT.ink,
      });
      slide.addText(row.detail, {
        x: 2.38,
        y: ry,
        w: 3.9,
        h: 0.72,
        fontFace: FONT_SANS,
        fontSize: 9.1,
        color: LIGHT.secondary,
        valign: "top",
      });
    });

    // Right Card: End-to-End API & Escrow-First Workflow (5 Steps)
    addCard(slide, {
      x: 6.68,
      y: 1.32,
      w: 6.053,
      h: 5.48,
      dark: false,
      topAccentColor: LIGHT.okInk,
    });

    slide.addText("END-TO-END API & ESCROW-FIRST WORKFLOW", {
      x: 6.9,
      y: 1.48,
      w: 5.5,
      h: 0.24,
      fontFace: FONT_MONO,
      fontSize: 9.2,
      bold: true,
      charSpacing: 1.3,
      color: LIGHT.okInk,
    });

    const apiSteps = [
      {
        num: "01",
        endpoint: "POST /api/rto-lookup",
        desc: "Fetches Vahan Car Kundli (20+ luxury & Indian brands: BMW, Mercedes, Land Rover, Audi, Kia, Maruti, Tata, etc.), owner serial, active loan & e-challans.",
      },
      {
        num: "02",
        endpoint: "POST /api/escrow/order  ·  Escrow-First Buyer Lock",
        desc: "Buyer/Broker locks funds in Razorpay Escrow before documents are verified—giving the Seller verified proof of funds without releasing money early.",
      },
      {
        num: "03",
        endpoint: "POST /api/upload  ·  Zero-Trust Document Firewall",
        desc: "Validates %PDF-/image magic bytes, blocks /JavaScript PDFs, enforces slot matching & plate/chassis 2FA, and runs SIE OCR/STT.",
      },
      {
        num: "04",
        endpoint: "POST /api/analyze  ·  9-Model SIE Reconciliation",
        desc: "Computes server-canonical net payout (Agreed Price − Token − Unpaid Challans), masks PII, and evaluates all 5 RTO gates.",
      },
      {
        num: "05",
        endpoint: "POST /api/approve & /api/escrow/refund  ·  Auto-Release",
        desc: "Auto-disburses escrowed funds on 5/5 green checks (UTR settlement + SOLD stamp + Email/PDF receipt), or triggers 1-Click Live Razorpay Refund (rfnd_...) on failure.",
      },
    ];

    apiSteps.forEach((st, idx) => {
      const sy = 1.84 + idx * 0.97;
      addCard(slide, {
        x: 6.9,
        y: sy,
        w: 5.62,
        h: 0.87,
        dark: false,
        fill: idx === 4 ? LIGHT.okBg : LIGHT.strip,
        borderColor: idx === 4 ? "A7DFC3" : LIGHT.border,
      });

      slide.addText(st.num, {
        x: 7.04,
        y: sy + 0.08,
        w: 0.38,
        h: 0.24,
        fontFace: FONT_MONO,
        fontSize: 9.5,
        bold: true,
        color: idx === 4 ? LIGHT.okInk : LIGHT.accent,
      });

      slide.addText(st.endpoint, {
        x: 7.42,
        y: sy + 0.08,
        w: 4.98,
        h: 0.24,
        fontFace: FONT_MONO,
        fontSize: 8.8,
        bold: true,
        color: LIGHT.ink,
      });

      slide.addText(st.desc, {
        x: 7.04,
        y: sy + 0.34,
        w: 5.36,
        h: 0.48,
        fontFace: FONT_SANS,
        fontSize: 8.9,
        color: LIGHT.secondary,
        valign: "top",
      });
    });
  }

  // =========================================================================
  // SLIDE 6 (06 / 07) — LIVE DEMO CASES, SECURITY & CONSUMER UTILITIES (Light #EAE5DC)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    addSlideChrome(slide, {
      dark: false,
      pageNum: 6,
      kicker: "05 · Live Verification & Zero-Trust Hardening",
      headline: "Verified Across 5 Real-World Scenarios & 51/51 Security Tests",
      headlineFontSize: 22,
    });

    // Top Compact Table: 5 Live Indian Used-Car Scenarios
    addCard(slide, {
      x: 0.6,
      y: 1.3,
      w: 12.133,
      h: 3.3,
      dark: false,
    });

    slide.addShape("rect", {
      x: 0.61,
      y: 1.31,
      w: 12.113,
      h: 0.36,
      fill: { color: LIGHT.strip },
      line: { color: LIGHT.border, width: 0.5 },
    });

    const cols = [
      { label: "CASE & VEHICLE", x: 0.8, w: 3.05 },
      { label: "HSRP PLATE", x: 3.92, w: 1.68 },
      { label: "REAL-WORLD WHATSAPP INPUT", x: 5.7, w: 4.15 },
      { label: "AGENT OUTCOME", x: 9.94, w: 2.6 },
    ];
    cols.forEach((c) => {
      slide.addText(c.label, {
        x: c.x,
        y: 1.37,
        w: c.w,
        h: 0.24,
        fontFace: FONT_MONO,
        fontSize: 8.2,
        bold: true,
        color: LIGHT.muted,
        charSpacing: 1.0,
      });
    });

    const cases = [
      {
        title: "Case 1 · Hyundai i20 Asta 2021",
        logo: "hyundai.png",
        plate: "MH 12 AB 4589",
        input: "RC + HDFC Form 35 NOC + Zero Challans + ₹50k UPI + Insurance & PUC",
        badge: "✓ Safe · ₹4,35,000 Auto-Released",
        tone: "ok" as const,
      },
      {
        title: "Case 2 · Honda City V MT 2021",
        logo: "honda.png",
        plate: "MH 14 JK 7721",
        input: "Marathi voice (“2021 chi silver City”) + handwritten slip + ₹2,000 challan",
        badge: "✓ Challan Cut · ₹4,98,000",
        tone: "ok" as const,
      },
      {
        title: "Case 3 · Maruti Swift ZXI 2020",
        logo: "maruti.png",
        plate: "MH 01 DR 3310",
        input: "Unlabelled ₹10k third-party UPI + smudged challan note (52% confidence)",
        badge: "Clarify · Interactive Ask",
        tone: "warn" as const,
      },
      {
        title: "Case 4 · Tata Nexon XZ+ 2022",
        logo: "tata.png",
        plate: "MH 02 EX 9012",
        input: "Active ICICI loan on RC + voice asking payout before Form 35 NOC",
        badge: "Loan Locked · ₹4,20,000 Held",
        tone: "danger" as const,
      },
      {
        title: "Case 5 · Tata Nexon XZ+ 2022",
        logo: "tata.png",
        plate: "MH 02 EX 9012",
        input: "Hostile threat (“police case / fraud / dhokhebaaz”)",
        badge: "Fixed · Qwen3Guard Formal Rewrite",
        tone: "warn" as const,
      },
    ];

    cases.forEach((c, idx) => {
      const ry = 1.74 + idx * 0.56;
      if (idx > 0) {
        slide.addShape("line", {
          x: 0.78,
          y: ry - 0.05,
          w: 11.773,
          h: 0,
          line: { color: LIGHT.border, width: 0.5 },
        });
      }

      addContainedPng(slide, path.join(CAR_LOGOS_DIR, c.logo), {
        x: 0.8,
        y: ry + 0.1,
        w: 0.34,
        h: 0.24,
      });

      slide.addText(c.title, {
        x: 1.2,
        y: ry + 0.08,
        w: 2.66,
        h: 0.28,
        valign: "middle",
        fontFace: FONT_SANS,
        fontSize: 9.8,
        bold: true,
        color: LIGHT.ink,
      });

      addHsrpPlate(slide, {
        x: 3.92,
        y: ry + 0.06,
        w: 1.66,
        h: 0.34,
        dark: false,
        plateText: c.plate,
        fontSize: 8.6,
      });

      slide.addText(c.input, {
        x: 5.7,
        y: ry + 0.04,
        w: 4.15,
        h: 0.4,
        valign: "middle",
        fontFace: FONT_SANS,
        fontSize: 9.2,
        color: LIGHT.secondary,
      });

      addStatusBadge(slide, {
        x: 9.94,
        y: ry + 0.08,
        w: 2.6,
        h: 0.3,
        text: c.badge,
        tone: c.tone,
        dark: false,
        fontSize: 8.2,
      });
    });

    // Bottom 2 Columns: Cybersecurity Controls & Consumer Utilities
    addCard(slide, {
      x: 0.6,
      y: 4.78,
      w: 5.95,
      h: 2.02,
      dark: false,
      topAccentColor: LIGHT.accent,
    });

    slide.addText("CYBERSECURITY & INTEGRITY (51/51 TESTS)", {
      x: 0.82,
      y: 4.94,
      w: 5.5,
      h: 0.24,
      fontFace: FONT_MONO,
      fontSize: 9,
      bold: true,
      charSpacing: 1.1,
      color: LIGHT.accent,
    });

    const secBullets = [
      "Supabase Bearer auth + Buyer/Broker/Seller RBAC (401/403 locks) & server-canonical pricing",
      "Magic-byte + malicious PDF /JavaScript blocking & Plate/Chassis 2FA anti-spoofing",
      "HMAC-SHA256 state tokens + double-spend/replay locks, NuNER PII redaction & HTTP security headers",
    ];
    secBullets.forEach((b, i) => {
      slide.addText(`✓  ${b}`, {
        x: 0.82,
        y: 5.26 + i * 0.48,
        w: 5.52,
        h: 0.44,
        fontFace: FONT_SANS,
        fontSize: 9.6,
        color: LIGHT.ink,
        valign: "top",
      });
    });

    addCard(slide, {
      x: 6.78,
      y: 4.78,
      w: 5.953,
      h: 2.02,
      dark: false,
      topAccentColor: LIGHT.okInk,
    });

    slide.addText("INDIAN CONSUMER UTILITIES BUILT IN", {
      x: 7.0,
      y: 4.94,
      w: 5.5,
      h: 0.24,
      fontFace: FONT_MONO,
      fontSize: 9,
      bold: true,
      charSpacing: 1.1,
      color: LIGHT.okInk,
    });

    const utilBullets = [
      "Full Vahan Car Kundli lookup (Standard & BH plates) + 2FA seller-document cross-check",
      "1st/2nd/3rd Ownership History Timeline & Own-Car Escrow Calculator",
      "Interactive 6-point RTO handover checklist & Dual-theme UI (RC Paper Light / Matte Cluster Dark)",
    ];
    utilBullets.forEach((b, i) => {
      slide.addText(`✓  ${b}`, {
        x: 7.0,
        y: 5.26 + i * 0.48,
        w: 5.52,
        h: 0.44,
        fontFace: FONT_SANS,
        fontSize: 9.6,
        color: LIGHT.ink,
        valign: "top",
      });
    });
  }

  // =========================================================================
  // SLIDE 7 (07 / 07) — CLOSING SLIDE (Dark #0F0F0F)
  // =========================================================================
  {
    const slide = pptx.addSlide();
    slide.background = { color: DARK.canvas };

    slide.addShape("rect", {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.055,
      fill: { color: DARK.accent },
      line: { color: DARK.accent, width: 0 },
    });

    const heroLogoH = 1.16;
    const heroLogoW = heroLogoH * LOGO_ASPECT;
    slide.addImage({
      path: LOGO_DARK,
      x: (13.333 - heroLogoW) / 2,
      y: 0.96,
      w: heroLogoW,
      h: heroLogoH,
    });

    slide.addShape("rect", {
      x: (13.333 - 1.1) / 2,
      y: 2.3,
      w: 1.1,
      h: 0.045,
      fill: { color: DARK.accent },
      line: { color: DARK.accent, width: 0 },
    });

    addHsrpPlate(slide, {
      x: (13.333 - 6.1) / 2,
      y: 2.62,
      w: 6.1,
      h: 0.78,
      dark: true,
      plateText: "RC · NOC · ESCROW",
      rightLabel: "✓ CLEAR",
      rightTone: "ok",
      fontSize: 16.5,
    });

    slide.addText("Safe Used-Car Deals Without the 15% Dealer Tax.", {
      x: 0.9,
      y: 3.74,
      w: 11.533,
      h: 0.56,
      align: "center",
      fontFace: FONT_SANS,
      fontSize: 26,
      bold: true,
      color: DARK.ink,
    });

    slide.addText(
      "Live at gaadiclear-inferathon.vercel.app · Escrow-first protection, 9 Superlinked SIE models, zero-trust RTO firewall & bilingual EN/HI/MR workflows.",
      {
        x: 1.5,
        y: 4.38,
        w: 10.333,
        h: 0.56,
        align: "center",
        fontFace: FONT_SANS,
        fontSize: 13,
        italic: true,
        color: DARK.secondary,
      }
    );

    const closingCards = [
      {
        k: "GITHUB REPOSITORY",
        v: "github.com/VIHAR2212/gaadiclear-inferathon",
      },
      {
        k: "AI & ESCROW ENGINE",
        v: "Superlinked SIE (9 Models) · Razorpay Escrow",
      },
      {
        k: "QUALITY & LICENSE",
        v: "51/51 Automated Tests · Apache 2.0 Open Source",
      },
    ];

    closingCards.forEach((card, idx) => {
      const cx = 0.65 + idx * 4.11;
      addCard(slide, {
        x: cx,
        y: 5.42,
        w: 3.82,
        h: 1.12,
        dark: true,
        fill: DARK.surface,
        borderColor: DARK.borderStrong,
        topAccentColor: idx === 1 ? DARK.okInk : DARK.accent,
      });

      slide.addText(card.k, {
        x: cx + 0.2,
        y: 5.6,
        w: 3.42,
        h: 0.24,
        fontFace: FONT_MONO,
        fontSize: 8.6,
        bold: true,
        charSpacing: 1.2,
        color: idx === 1 ? DARK.okInk : DARK.accentBright,
      });

      slide.addText(card.v, {
        x: cx + 0.2,
        y: 5.9,
        w: 3.42,
        h: 0.48,
        fontFace: FONT_SANS,
        fontSize: 10.8,
        bold: true,
        color: DARK.ink,
        valign: "top",
      });
    });

    slide.addShape("line", {
      x: 0.65,
      y: 6.96,
      w: 12.033,
      h: 0,
      line: { color: DARK.border, width: 0.6 },
    });
    slide.addText(
      "GaadiClear  ·  Used-Car RTO Verification & Escrow Agent  ·  Infer-a-Thon Track 1",
      {
        x: 0.65,
        y: 7.04,
        w: 9.8,
        h: 0.26,
        fontFace: FONT_SANS,
        fontSize: 8.8,
        color: DARK.muted,
      }
    );
    slide.addText("07 / 07", {
      x: 11.4,
      y: 7.04,
      w: 1.283,
      h: 0.26,
      align: "right",
      fontFace: FONT_MONO,
      fontSize: 9.2,
      bold: true,
      color: DARK.muted,
    });
  }

  await pptx.writeFile({ fileName: OUTPUT_PPTX });
  console.log(`Generated ${TOTAL_SLIDES}-slide deck: ${OUTPUT_PPTX}`);
}

generateDeck().catch((err) => {
  console.error("Failed to generate GaadiClear pitch deck:", err);
  process.exit(1);
});
