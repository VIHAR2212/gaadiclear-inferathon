"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { buildUpiPaymentUri } from "@/lib/escrow/upi-qr";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Printer,
  Check,
  ShieldCheck,
  Lock,
} from "lucide-react";

interface SlideMeta {
  id: number;
  label: string;
  dark: boolean;
}

const SLIDES: SlideMeta[] = [
  { id: 1, label: "Cover", dark: true },
  { id: 2, label: "Problem", dark: false },
  { id: 3, label: "5-Tab Flow", dark: false },
  { id: 4, label: "Product UI", dark: true },
  { id: 5, label: "SIE Models", dark: true },
  { id: 6, label: "Rule Gates", dark: false },
  { id: 7, label: "5 Demo Cases", dark: false },
  { id: 8, label: "Trust Layer", dark: true },
  { id: 9, label: "Security Proof", dark: false },
  { id: 10, label: "Live Demo", dark: true },
];

function HsrpPlate({
  plate,
  rightLabel,
  rightTone = "ok",
  dark = false,
  compact = false,
}: {
  plate: string;
  rightLabel?: string;
  rightTone?: "ok" | "accent" | "danger" | "warn";
  dark?: boolean;
  compact?: boolean;
}) {
  const surface = dark
    ? "bg-[#1B1B19] border-[#43413B] text-[#F3F2EE]"
    : "bg-white border-[#C5C0B3] text-[#141413]";
  const blue = dark ? "bg-[#1D4ED8]" : "bg-[#0038A8]";
  const rightStyles =
    rightTone === "accent"
      ? dark
        ? "bg-[#2C1B12] text-[#F0783E] border-[#43413B]"
        : "bg-[#FDF0E9] text-[#C84B11] border-[#DCD8CE]"
      : rightTone === "danger"
      ? dark
        ? "bg-[#2B1514] text-[#F2746B] border-[#43413B]"
        : "bg-[#FEE4E2] text-[#B42318] border-[#DCD8CE]"
      : dark
      ? "bg-[#14241B] text-[#63C98F] border-[#43413B]"
      : "bg-[#EBF5EE] text-[#15613C] border-[#DCD8CE]";

  return (
    <div
      className={`inline-flex items-stretch rounded-xl border overflow-hidden select-none ${surface} ${
        compact ? "h-8" : "h-[54px]"
      }`}
    >
      <div
        className={`${blue} ${
          compact ? "w-6" : "w-9"
        } shrink-0 flex flex-col items-center justify-center gap-0.5 text-white`}
      >
        <span
          className={`${
            compact ? "w-2 h-2" : "w-2.5 h-2.5"
          } rounded-full border border-white/80 flex items-center justify-center`}
        >
          <span className="w-0.5 h-0.5 rounded-full bg-white" />
        </span>
        <span
          className={`font-mono font-semibold leading-none tracking-[0.06em] ${
            compact ? "text-[6.5px]" : "text-[8px]"
          }`}
        >
          IND
        </span>
      </div>
      <div
        className={`flex-1 flex items-center justify-center font-mono font-semibold tabular-nums whitespace-nowrap ${
          compact
            ? "px-2.5 text-[11px] tracking-[0.1em]"
            : "px-5 text-[18px] tracking-[0.14em]"
        }`}
      >
        {plate}
      </div>
      {rightLabel && (
        <div
          className={`shrink-0 border-l flex items-center justify-center font-mono font-semibold tracking-[0.1em] whitespace-nowrap ${rightStyles} ${
            compact ? "px-2 text-[9px]" : "px-4 text-[11.5px]"
          }`}
        >
          {rightLabel}
        </div>
      )}
    </div>
  );
}

function SlideFrame({
  dark,
  pageNum,
  kicker,
  headline,
  subtitle,
  children,
}: {
  dark: boolean;
  pageNum: number;
  kicker: string;
  headline: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`relative w-full h-full flex flex-col justify-between overflow-hidden ${
        dark ? "bg-[#0E0E0D] text-[#F3F2EE]" : "bg-[#EAE7DF] text-[#141413]"
      }`}
    >
      {dark && (
        <div className="absolute top-0 inset-x-0 h-[3px] bg-[#F0783E]" aria-hidden="true" />
      )}

      {/* Top Header */}
      <div className="px-10 pt-7 pb-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-block w-7 h-[3px] rounded-full ${
                dark ? "bg-[#F0783E]" : "bg-[#C84B11]"
              }`}
            />
            <span
              className={`font-mono text-[11px] font-semibold tracking-[0.16em] uppercase ${
                dark ? "text-[#F0783E]" : "text-[#C84B11]"
              }`}
            >
              {kicker}
            </span>
          </div>
          <img
            src={dark ? "/brand/gaadiclear-logo-dark.png" : "/brand/gaadiclear-logo-light.png"}
            alt="GaadiClear"
            width={555}
            height={180}
            referrerPolicy="no-referrer"
            className="h-7 w-auto object-contain select-none"
          />
        </div>
        <h2 className="mt-2.5 text-[28px] leading-[1.16] font-bold tracking-[-0.02em] font-display">
          {headline}
        </h2>
        <p
          className={`mt-1.5 text-[13.5px] leading-snug max-w-[960px] ${
            dark ? "text-[#B4B2AA]" : "text-[#5C5A54]"
          }`}
        >
          {subtitle}
        </p>
      </div>

      {/* Main Slide Body */}
      <div className="flex-1 px-10 py-2 flex flex-col justify-center min-h-0">{children}</div>

      {/* Bottom Footer */}
      <div
        className={`mx-10 mb-5 pt-2.5 border-t flex items-center justify-between text-[10.5px] ${
          dark
            ? "border-[#2C2B27] text-[#8C8A82]"
            : "border-[#DCD8CE] text-[#75726A]"
        }`}
      >
        <span>GaadiClear · Used-Car RTO Verification &amp; Escrow Agent · Infer-a-Thon Track 1</span>
        <span className="font-mono font-semibold tabular-nums">
          {String(pageNum).padStart(2, "0")} / {SLIDES.length}
        </span>
      </div>
    </div>
  );
}

function renderSlideContent(slideNumber: number, upiQrDataUrl: string | null) {
  switch (slideNumber) {
    case 1:
      return (
        <div className="relative w-full h-full bg-[#0E0E0D] text-[#F3F2EE] flex flex-col justify-between px-12 py-8 overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-[4px] bg-[#F0783E]" aria-hidden="true" />

          {/* Top Bar */}
          <div className="flex items-center justify-between border-b border-[#2C2B27] pb-3.5">
            <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-[#F0783E]">
              INFER-A-THON · TRACK 1: AGENTIC BUSINESSES IN INDIA
            </span>
            <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#8C8A82]">
              SUPERLINKED SIE SERVERLESS
            </span>
          </div>

          {/* Center Hero */}
          <div className="flex flex-col items-center text-center my-auto py-4">
            <img
              src="/brand/gaadiclear-logo-dark.png"
              alt="GaadiClear"
              width={555}
              height={180}
              referrerPolicy="no-referrer"
              className="h-[96px] w-auto object-contain select-none"
            />
            <div className="mt-4 h-[3px] w-20 rounded-full bg-[#F0783E]" />

            <div className="mt-6">
              <HsrpPlate plate="MH 12 AB 4589" rightLabel="✓ CLEAR" rightTone="ok" dark />
            </div>

            <h1 className="mt-6 text-[30px] font-bold tracking-[-0.02em] text-[#F3F2EE] font-display">
              Used-Car RTO Verification &amp; Guardrail-Protected Escrow
            </h1>
            <p className="mt-2.5 text-[14.5px] text-[#B4B2AA] max-w-[780px] leading-relaxed">
              Turning messy WhatsApp RC photos, bank Form 35 NOC PDFs, UPI token screenshots, and
              Marathi/Hindi voice notes into verified instant UPI QR &amp; escrow payouts.
            </p>
          </div>

          {/* Bottom Strip */}
          <div className="grid grid-cols-4 gap-6 border-t border-[#2C2B27] pt-4">
            {[
              { k: "AI BACKBONE", v: "8+ Specialist SIE Models" },
              { k: "PAYMENTS & PROOF", v: "NPCI UPI QR · PDF/PNG" },
              { k: "COMPLIANCE", v: "MV Act 1988 · Rule 61" },
              { k: "VERIFICATION", v: "51/51 Automated Tests" },
            ].map((item) => (
              <div key={item.k}>
                <div className="font-mono text-[9.5px] tracking-[0.14em] text-[#8C8A82]">
                  {item.k}
                </div>
                <div className="mt-0.5 text-[13px] font-semibold text-[#F3F2EE]">{item.v}</div>
              </div>
            ))}
          </div>
        </div>
      );

    case 2:
      return (
        <SlideFrame
          dark={false}
          pageNum={2}
          kicker="01 · The Problem"
          headline="India’s Used-Car Market Runs on Unverified WhatsApp Chats"
          subtitle="Peer-to-peer and broker deals move lakhs of rupees over unstructured photos, PDFs, and regional voice notes—with zero compliance checks."
        >
          <div className="grid grid-cols-3 gap-5">
            {[
              {
                num: "01",
                tag: "HIGHEST LOSS RISK",
                tagClass: "bg-[#FEE4E2] text-[#B42318]",
                title: "Hidden Bank Loans (Hypothecation)",
                body: "Buyers transfer ₹4L–₹10L without checking if an active bank loan sits on the RC or if a verified Form 35 NOC exists under Motor Vehicles Rule 61.",
                result: "RTO blocks ownership transfer; bank can repossess the car.",
              },
              {
                num: "02",
                tag: "UNSTRUCTURED DATA",
                tagClass: "bg-[#FEF3C7] text-[#9A4A06]",
                title: "Messy Vernacular Evidence",
                body: "Deals mix RC card photos, handwritten bech-nama slips, Parivahan e-challan PDFs, UPI screenshots, and Marathi/Hindi voice notes.",
                result: "Unpaid traffic challans and wrong vehicle matches slip through.",
              },
              {
                num: "03",
                tag: "TRUST DEFICIT",
                tagClass: "bg-[#FDF0E9] text-[#C84B11]",
                title: "UPI Disputes & Zero Audit Trail",
                body: "Third-party UPI tokens arrive from relatives’ accounts, sellers push for off-platform cash without NOC, and disputes escalate into threats.",
                result: "Buyers and brokers lose money with no tamper-proof deal record.",
              },
            ].map((item) => (
              <div
                key={item.num}
                className="rounded-xl bg-white border border-[#DCD8CE] p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[16px] font-bold text-[#C84B11]">
                      {item.num}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-md font-mono text-[9.5px] font-semibold tracking-[0.08em] ${item.tagClass}`}
                    >
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[16.5px] font-bold text-[#141413] leading-snug">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-[12.5px] text-[#5C5A54] leading-relaxed">{item.body}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-[#DCD8CE] text-[11.5px] font-semibold text-[#141413]">
                  {item.result}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 relative rounded-xl bg-[#181816] text-[#F5F4F0] px-6 py-4 overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-[2.5px] bg-[#C84B11]" />
            <div className="font-mono text-[10px] font-semibold tracking-[0.14em] text-[#F0783E]">
              THE MARKET GAP
            </div>
            <p className="mt-1 text-[13px] text-[#F5F4F0] leading-snug">
              Cars24 &amp; Spinny charge 8–15% dealer margins via rigid web forms. Zero consumer
              agents audit Indian WhatsApp deal streams, enforce Rule 61 NOC gates, and protect
              peer-to-peer escrow payouts.
            </p>
          </div>
        </SlideFrame>
      );

    case 3:
      return (
        <SlideFrame
          dark={false}
          pageNum={3}
          kicker="02 · The Solution"
          headline="From Messy Deal Stream to Safe Escrow & Receipt in 5 Tabs"
          subtitle="One crisp decision per screen in English, हिन्दी, or मराठी—matching how Indian buyers, sellers, and brokers actually close deals."
        >
          {/* App 5-Tab Stepper Mirror */}
          <div className="grid grid-cols-5 gap-3 mb-4">
            {[
              "1 · RTO Check",
              "2 · Sent Papers",
              "3 · Guarded Chat",
              "4 · Safe Pay",
              "5 · Receipt",
            ].map((lbl, idx) => (
              <div key={lbl} className="text-center">
                <div
                  className={`text-[12px] font-semibold pb-2 border-b-2 ${
                    idx === 0
                      ? "text-[#C84B11] border-[#C84B11]"
                      : idx === 4
                      ? "text-[#15613C] border-[#15613C]"
                      : "text-[#5C5A54] border-[#C5C0B3]"
                  }`}
                >
                  {lbl}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-4 gap-4">
            {[
              {
                step: "STEP 01",
                title: "RTO & 5 Checks",
                bullets: [
                  "Instant Vahan Car Kundli for any Indian or BH plate + owner history",
                  "Two-line Vahan vs. Physical Paper audit (RC, Loan, Challans, Ins., PUC)",
                  "Zero-Trust Document Firewall blocks fake PDFs & wrong-car uploads",
                ],
                badge: "Blocks unsafe deals early",
                badgeClass: "bg-[#FDF0E9] text-[#C84B11]",
              },
              {
                step: "STEP 02",
                title: "2×2 Evidence Cards",
                bullets: [
                  "Reads RC photos, Form 35 PDFs, UPI & Marathi/Hindi voice",
                  "Replaces raw OCR dumps with structured 2×2 factual cards",
                  "Cross-matches chassis last-5 & bank against Vahan 2FA",
                ],
                badge: "Zero guesswork on docs",
                badgeClass: "bg-[#EFEDE7] text-[#5C5A54]",
              },
              {
                step: "STEP 03",
                title: "Guarded WhatsApp",
                bullets: [
                  "Drafts polite EN / HI / MR replies with audio listen",
                  "Qwen3Guard blocks threats & off-platform cash coercion",
                  "Rewrites hostile drafts into Formal Escrow Notices",
                ],
                badge: "Compliant bilingual comms",
                badgeClass: "bg-[#FEF3C7] text-[#9A4A06]",
              },
              {
                step: "STEP 04 & 05",
                title: "Instant UPI QR & Receipt",
                bullets: [
                  "Full-balance ledger (no ₹50k cap): Price − Token − Unpaid Challans",
                  "UPI QR up to the ₹1L/day limit, RTGS/NEFT/IMPS above it, Razorpay checkout (test mode)",
                  "Branded PDF & PNG receipts (MV Act 1988) + permanent SOLD lock",
                ],
                badge: "Instant QR · Tamper-proof",
                badgeClass: "bg-[#EBF5EE] text-[#15613C]",
              },
            ].map((s) => (
              <div
                key={s.step}
                className="rounded-xl bg-white border border-[#DCD8CE] p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="font-mono text-[10px] font-semibold tracking-[0.14em] text-[#C84B11]">
                    {s.step}
                  </div>
                  <h3 className="mt-1.5 text-[15px] font-bold text-[#141413]">{s.title}</h3>
                  <ul className="mt-3 space-y-2.5 text-[11.5px] text-[#5C5A54] leading-snug">
                    {s.bullets.map((b) => (
                      <li key={b} className="flex gap-1.5">
                        <span className="text-[#C84B11] font-bold">·</span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div
                  className={`mt-4 px-2.5 py-1.5 rounded-lg text-center text-[10.5px] font-semibold ${s.badgeClass}`}
                >
                  {s.badge}
                </div>
              </div>
            ))}
          </div>
        </SlideFrame>
      );

    case 4:
      return (
        <SlideFrame
          dark={true}
          pageNum={4}
          kicker="03 · Product Experience"
          headline="Designed Like an Indian RC Smart Card & Instrument Cluster"
          subtitle="Tactile high-contrast components—HSRP plate search, dark vehicle anchor card, 5-row RTO checks, and recessed 2×2 extracted evidence."
        >
          <div className="grid grid-cols-12 gap-5 items-stretch">
            {/* Left: Vehicle Anchor + 5-Row RTO Checks */}
            <div className="col-span-7 flex flex-col gap-3.5">
              <div className="relative rounded-xl bg-[#23221F] border border-[#36342F] px-5 py-3.5 overflow-hidden">
                <div className="absolute top-0 inset-x-0 h-[2px] bg-[#F0783E]" />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <img
                      src="/car-logos/tata.png"
                      alt="Tata Motors"
                      className="h-6 w-8 object-contain select-none shrink-0"
                    />
                    <div className="text-[17px] font-bold text-[#F3F2EE]">Tata Nexon XZ+ · 2022</div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#331917] text-[#F2746B] text-[11px] font-semibold">
                    <Lock className="w-3 h-3" /> Locked
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between font-mono text-[12px]">
                  <span className="text-[#A3A096]">MH 02 EX 9012 · Chassis …01244</span>
                  <span className="text-[#F3F2EE] font-semibold tabular-nums">
                    Balance ₹4,20,000
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#1B1B19] border border-[#2C2B27] divide-y divide-[#2C2B27]">
                {[
                  {
                    t: "1. Chassis & RC",
                    s: "97% match · RC & docs verified",
                    b: "OK",
                    cls: "bg-[#14241B] text-[#63C98F]",
                  },
                  {
                    t: "2. Loan NOC",
                    s: "ICICI loan active · Form 35 NOC needed",
                    b: "Blocked",
                    cls: "bg-[#2B1514] text-[#F2746B]",
                    danger: true,
                  },
                  {
                    t: "3. Fines & UPI",
                    s: "0 challans · UPI ₹2,30,000 verified",
                    b: "OK",
                    cls: "bg-[#14241B] text-[#63C98F]",
                  },
                  {
                    t: "4. Vehicle Insurance",
                    s: "Vahan valid till May 2027 · awaits policy PDF",
                    b: "Upload Needed",
                    cls: "bg-[#291F0F] text-[#F2B041]",
                  },
                  {
                    t: "5. PUC Certificate",
                    s: "Vahan valid till Jun 2027 · awaits PUC PDF",
                    b: "Upload Needed",
                    cls: "bg-[#291F0F] text-[#F2B041]",
                  },
                ].map((r) => (
                  <div key={r.t} className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[12.5px] font-semibold text-[#F3F2EE]">{r.t}</div>
                      <div
                        className={`text-[11px] ${
                          r.danger ? "text-[#F2746B]" : "text-[#B4B2AA]"
                        }`}
                      >
                        {r.s}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-[10.5px] font-semibold whitespace-nowrap ${r.cls}`}
                    >
                      {r.b}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: HSRP Bar + Recessed 2x2 Evidence Card + Instant Unlock */}
            <div className="col-span-5 flex flex-col gap-3.5 justify-between">
              <HsrpPlate plate="MH 02 EX 9012" rightLabel="CHECK" rightTone="accent" dark />

              <div className="rounded-xl bg-[#1B1B19] border border-[#2C2B27] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#1E293B] text-[#CBD5E1] font-mono text-[10px] font-semibold">
                      IMG
                    </span>
                    <span className="text-[13.5px] font-semibold text-[#F3F2EE]">
                      RC Smart Card
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-[#2B1514] text-[#F2746B] text-[10.5px] font-semibold">
                    Active Loan
                  </span>
                </div>

                {/* Recessed #121211 2x2 Readout */}
                <div className="mt-3 rounded-lg bg-[#121211] border border-[#2C2B27] p-3 grid grid-cols-2 gap-3 font-mono">
                  {[
                    { k: "CHASSIS", v: "…01244" },
                    { k: "OWNER", v: "Vivek Nair" },
                    { k: "BANK", v: "ICICI Bank Ltd" },
                    { k: "REG NO", v: "MH 02 EX 9012" },
                  ].map((f) => (
                    <div key={f.k}>
                      <div className="text-[9px] tracking-[0.12em] text-[#9C9A92]">{f.k}</div>
                      <div className="text-[12px] font-semibold text-[#F3F2EE] mt-0.5">{f.v}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-[#14241B] border border-[#244533] p-4">
                <div className="font-mono text-[10px] font-semibold tracking-[0.14em] text-[#63C98F]">
                  ZERO-TRUST FIREWALL + LIVE UNLOCK
                </div>
                <p className="mt-1.5 text-[12px] text-[#F3F2EE] leading-relaxed">
                  Document Firewall rejects wrong-car or malicious PDFs (HTTP 422 + FRAUD_ALERT).
                  Verified ICICI Form 35 PDF clears Rule 61 → Banner flips{" "}
                  <strong>Locked → ✓ Safe</strong> live.
                </p>
              </div>
            </div>
          </div>
        </SlideFrame>
      );

    case 5:
      return (
        <SlideFrame
          dark={true}
          pageNum={5}
          kicker="04 · AI Architecture"
          headline="Specialist Open Models Orchestrated on Superlinked SIE Serverless"
          subtitle="Every inference call routes through api.superlinked.com/v1 using task-specific open models in parallel—fast, structured, and auditable."
        >
          <div className="grid grid-cols-2 gap-3.5">
            {[
              {
                stage: "INGEST · PHOTO OCR",
                slug: "zai-org/GLM-OCR",
                desc: "Extracts RC smart cards, handwritten bech-nama slips & UPI screenshots",
                c: "text-[#F0783E]",
              },
              {
                stage: "INGEST · PDF OCR + FAILOVER",
                slug: "lightonai/LightOnOCR-2-1B",
                desc: "Parses Form 35 NOC, Challan, Insurance & PUC PDFs (retry + GLM-OCR failover)",
                c: "text-[#F0783E]",
              },
              {
                stage: "INGEST · VOICE STT",
                slug: "openai/whisper-large-v3-turbo",
                desc: "Transcribes Marathi, Hindi, Hinglish & English WhatsApp voice notes",
                c: "text-[#F0783E]",
              },
              {
                stage: "MATCH · EMBED + RERANK",
                slug: "snowflake-arctic-embed-l-v2.0 + Qwen/Qwen3-Reranker-4B",
                desc: "Fuzzy vehicle-to-document matching against the 0.75 confidence gate",
                c: "text-[#B4B2AA]",
              },
              {
                stage: "REASON · JSON & MATH",
                slug: "Qwen/Qwen3.8-27B-FP8",
                desc: "Produces typed DealAnalysisResult JSON, escrow ledger & EN/HI/MR replies",
                c: "text-[#B4B2AA]",
              },
              {
                stage: "COMPLIANCE · ZERO-SHOT",
                slug: "MoritzLaurer/deberta-v3-large-zeroshot-v2.0",
                desc: "Deterministic yes/no verification of loan closure & challan compliance",
                c: "text-[#63C98F]",
              },
              {
                stage: "PRIVACY · PII NER",
                slug: "numind/NuNER_Zero-span",
                desc: "Identifies & masks Aadhaar, PAN & Indian phone numbers across outputs",
                c: "text-[#63C98F]",
              },
              {
                stage: "SAFETY · GUARDRAIL",
                slug: "Qwen/Qwen3Guard-Gen-4B",
                desc: "Blocks threats, abuse, forged-doc asks & off-platform escrow bypass",
                c: "text-[#F2B041]",
              },
            ].map((m) => (
              <div
                key={m.slug}
                className="rounded-xl bg-[#1B1B19] border border-[#2C2B27] px-4 py-3"
              >
                <div className={`font-mono text-[9.5px] font-semibold tracking-[0.14em] ${m.c}`}>
                  {m.stage}
                </div>
                <div className="mt-0.5 font-mono text-[12px] font-semibold text-[#F3F2EE]">
                  {m.slug}
                </div>
                <div className="mt-1 text-[11.5px] text-[#B4B2AA] leading-snug">{m.desc}</div>
              </div>
            ))}
          </div>

          <div className="mt-3.5 rounded-lg bg-[#121211] border border-[#43413B] px-4 py-2.5 font-mono text-[11px] text-[#B4B2AA]">
            8-Model Live Health Prober (/api/sie-health · 15s cache) · PDF Cold-Start Failover ·
            Graceful offline fallback
          </div>
        </SlideFrame>
      );

    case 6:
      return (
        <SlideFrame
          dark={false}
          pageNum={6}
          kicker="05 · Deterministic Controls"
          headline="AI Extracts Evidence. Hard Rule Gates Decide When Money Moves."
          subtitle="LLMs never hold unilateral payout authority—every deal clears three hard deterministic gates and a Zero-Trust Document Firewall."
        >
          <div className="grid grid-cols-3 gap-5">
            {[
              {
                badge: "HARD LOCK · RULE 61",
                badgeCls: "bg-[#FEE4E2] text-[#B42318]",
                topBar: "bg-[#B42318]",
                title: "Loan NOC & Document Firewall",
                invariant: "active_on_rc && !form_35_noc_verified → LOCK",
                bullets: [
                  "Only verified PDF or photo OCR artifacts clear an active bank loan",
                  "Zero-Trust Document Firewall blocks wrong slot, wrong car, PDF JS & injection (422)",
                  "Raw .txt uploads or seller voice promises (“loan closed”) are blocked",
                ],
              },
              {
                badge: "AMBIGUITY · < 0.75",
                badgeCls: "bg-[#FEF3C7] text-[#9A4A06]",
                topBar: "bg-[#9A4A06]",
                title: "Never-Guess Confidence Gate",
                invariant: "match_confidence < 0.75 → NEEDS_CLARIFICATION",
                bullets: [
                  "Refuses to guess when an unlabelled ₹10k UPI arrives from an unknown sender",
                  "Pauses for Broker/Buyer confirmation & keeps UPI QR locked until clear",
                  "Recomputes net payable and mints a fresh HMAC-signed dealStateToken",
                ],
              },
              {
                badge: "SAFETY · QWEN3GUARD",
                badgeCls: "bg-[#EBF5EE] text-[#15613C]",
                topBar: "bg-[#15613C]",
                title: "Multilingual Safety & Anti-Bypass",
                invariant: "threat || off_platform_cash → BLOCK & REWRITE",
                bullets: [
                  "Blocks police threats & abuse in EN / HI / MR, Hinglish & Devanagari",
                  "Catches spaced evasion (f.i.r) & “skip escrow without NOC” coercion",
                  "Rewrites to Formal Escrow Notice & logs FRAUD_ALERT automatically",
                ],
              },
            ].map((g) => (
              <div
                key={g.title}
                className="relative rounded-xl bg-white border border-[#DCD8CE] p-5 flex flex-col overflow-hidden"
              >
                <div className={`absolute top-0 inset-x-0 h-[3px] ${g.topBar}`} />
                <span
                  className={`self-start px-2.5 py-0.5 rounded-md font-mono text-[9.5px] font-semibold tracking-[0.08em] ${g.badgeCls}`}
                >
                  {g.badge}
                </span>
                <h3 className="mt-3 text-[16px] font-bold text-[#141413] leading-snug">
                  {g.title}
                </h3>
                <div className="mt-3 rounded-lg bg-[#F6F4EF] border border-[#DCD8CE] px-3 py-2 font-mono text-[10.5px] font-semibold text-[#141413]">
                  {g.invariant}
                </div>
                <ul className="mt-4 space-y-2.5 text-[12px] text-[#5C5A54] leading-snug">
                  {g.bullets.map((b) => (
                    <li key={b} className="flex gap-2">
                      <span className="text-[#C84B11] font-bold">·</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </SlideFrame>
      );

    case 7:
      return (
        <SlideFrame
          dark={false}
          pageNum={7}
          kicker="06 · Live Demonstration"
          headline="Verified Across 5 Real-World Indian Used-Car Scenarios"
          subtitle="All 5 presets run live with 20 official transparent OEM logos, interactive document uploads, instant UPI QR & official receipts."
        >
          <div className="rounded-xl bg-white border border-[#DCD8CE] overflow-hidden">
            <div className="grid grid-cols-12 bg-[#F6F4EF] border-b border-[#DCD8CE] px-5 py-2.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-[#75726A]">
              <div className="col-span-3">CASE &amp; VEHICLE</div>
              <div className="col-span-2">HSRP PLATE</div>
              <div className="col-span-4">MESSY REAL-WORLD INPUT</div>
              <div className="col-span-3 text-right">AGENT OUTCOME</div>
            </div>
            <div className="divide-y divide-[#DCD8CE]">
              {[
                {
                  title: "Case 1 · All Papers Clear",
                  car: "Hyundai i20 Asta 2021",
                  logo: "/car-logos/hyundai.png",
                  plate: "MH 12 AB 4589",
                  input: "RC photo + HDFC Form 35 NOC + Zero-challan + ₹50k UPI + Insurance & PUC",
                  badge: "✓ Safe · ₹4,35,000",
                  cls: "bg-[#EBF5EE] text-[#15613C]",
                },
                {
                  title: "Case 2 · Marathi Voice + Slip",
                  car: "Honda City V MT 2021",
                  logo: "/car-logos/honda.png",
                  plate: "MH 14 JK 7721",
                  input: "Marathi voice (“2021 chi silver City”) + handwritten slip + ₹2,000 challan",
                  badge: "✓ Challan Cut · ₹4,98,000",
                  cls: "bg-[#EBF5EE] text-[#15613C]",
                },
                {
                  title: "Case 3 · Unknown UPI + Note",
                  car: "Maruti Swift ZXI 2020",
                  logo: "/car-logos/maruti.png",
                  plate: "MH 01 DR 3310",
                  input: "Unlabelled ₹10k third-party UPI + smudged split (52% confidence)",
                  badge: "Clarify · Interactive Ask",
                  cls: "bg-[#FEF3C7] text-[#9A4A06]",
                },
                {
                  title: "Case 4 · Bank Loan Pending",
                  car: "Tata Nexon XZ+ 2022",
                  logo: "/car-logos/tata.png",
                  plate: "MH 02 EX 9012",
                  input: "Active ICICI loan on RC + voice asking for payout before sending Form 35",
                  badge: "Loan Locked · ₹4,20,000",
                  cls: "bg-[#FEE4E2] text-[#B42318]",
                },
                {
                  title: "Case 5 · Rude Message Fixed",
                  car: "Tata Nexon XZ+ 2022",
                  logo: "/car-logos/tata.png",
                  plate: "MH 02 EX 9012",
                  input: "Hostile draft threatening police case / calling seller “fraud / dhokhebaaz”",
                  badge: "Fixed · Guardrail Rewrite",
                  cls: "bg-[#FEF3C7] text-[#9A4A06]",
                },
              ].map((c) => (
                <div
                  key={c.title}
                  className="grid grid-cols-12 items-center px-5 py-3 gap-3"
                >
                  <div className="col-span-3">
                    <div className="text-[12.5px] font-bold text-[#141413]">{c.title}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#75726A]">
                      <img
                        src={c.logo}
                        alt={c.car}
                        className="h-3.5 w-5 object-contain select-none shrink-0"
                      />
                      <span className="truncate">{c.car}</span>
                    </div>
                  </div>
                  <div className="col-span-2">
                    <HsrpPlate plate={c.plate} compact />
                  </div>
                  <div className="col-span-4 text-[11.5px] text-[#5C5A54] leading-snug">
                    {c.input}
                  </div>
                  <div className="col-span-3 flex justify-end">
                    <span
                      className={`px-3 py-1 rounded-lg text-[11px] font-semibold tabular-nums whitespace-nowrap ${c.cls}`}
                    >
                      {c.badge}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </SlideFrame>
      );

    case 8:
      return (
        <SlideFrame
          dark={true}
          pageNum={8}
          kicker="07 · End-to-End Trust Layer"
          headline="Multi-Party Deal Rooms, Instant UPI QR & Official Receipts"
          subtitle="Built for real Indian car deals between Brokers, Buyers & Sellers—with auth-gated codes, append-only logs, instant UPI QR & statutory receipts."
        >
          <div className="grid grid-cols-3 gap-5">
            {[
              {
                tag: "ROLE SEPARATION",
                tagCls: "bg-[#2C1B12] text-[#F0783E]",
                title: "Auth-Gated Codes & RBAC",
                metricLabel: "SIGN-IN REQUIRED INVITE CODE",
                metric: "GC8492X7A9",
                metricCls: "text-[#F0783E]",
                hasQr: false,
                bullets: [
                  "Sign-in required before joining private deals via 10-char share codes",
                  "Explicit Broker / Buyer / Seller role slots (409 hijack block)",
                  "Strict Seller Portal: RTO, Papers, Chat & Receipt — never Escrow (403)",
                ],
              },
              {
                tag: "IMMUTABLE TRAIL",
                tagCls: "bg-[#2B1514] text-[#F2746B]",
                title: "Tamper-Proof Per-Case Logs",
                metricLabel: "PUT / PATCH / DELETE BLOCKED",
                metric: "HTTP 405",
                metricCls: "text-[#F2746B]",
                hasQr: false,
                bullets: [
                  "Append-only history visible to Broker, Buyer & Seller in IST",
                  "Auto-labels VERIFIED_MATCH, DEAL_MISMATCH & Firewall FRAUD_ALERT",
                  "Server rules always override caller verdicts—cannot suppress alerts",
                ],
              },
              {
                tag: "INSTANT UPI QR & PROOF",
                tagCls: "bg-[#14241B] text-[#63C98F]",
                title: "NPCI UPI QR, Escrow & Receipts",
                metricLabel: "HMAC-SHA256 + MV ACT 1988",
                metric: "NPCI UPI 1.6",
                metricCls: "text-[#63C98F]",
                hasQr: true,
                bullets: [
                  "UPI QR for amounts up to ₹1L; RTGS/NEFT/IMPS bank transfer for the balance",
                  "Branded PDF & PNG receipts with car logo, HSRP plate & Indian rupee words",
                  "Cites MV Act 1988 Sec. 50/51/157 & Rule 61 + TEST/DEMO tag & SOLD lock",
                ],
              },
            ].map((p) => (
              <div
                key={p.title}
                className="rounded-xl bg-[#1B1B19] border border-[#2C2B27] p-5 flex flex-col"
              >
                <span
                  className={`self-start px-2.5 py-0.5 rounded-md font-mono text-[9.5px] font-semibold tracking-[0.08em] ${p.tagCls}`}
                >
                  {p.tag}
                </span>
                <h3 className="mt-3 text-[16px] font-bold text-[#F3F2EE]">{p.title}</h3>
                <div className="mt-3 rounded-lg bg-[#121211] border border-[#43413B] px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="font-mono text-[8.5px] tracking-[0.11em] text-[#9C9A92]">
                      {p.metricLabel}
                    </div>
                    <div className={`mt-0.5 font-mono text-[17px] font-bold ${p.metricCls}`}>
                      {p.metric}
                    </div>
                  </div>
                  {p.hasQr && upiQrDataUrl && (
                    <div className="p-1 rounded bg-white shrink-0">
                      <img
                        src={upiQrDataUrl}
                        alt="Sample NPCI UPI 1.6 Escrow QR"
                        className="w-12 h-12 object-contain block"
                      />
                    </div>
                  )}
                </div>
                <ul className="mt-4 space-y-2.5 text-[11.8px] text-[#B4B2AA] leading-snug">
                  {p.bullets.map((b) => (
                    <li key={b} className="flex gap-2">
                      <span className="text-[#F0783E] font-bold">·</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </SlideFrame>
      );

    case 9:
      return (
        <SlideFrame
          dark={false}
          pageNum={9}
          kicker="08 · Engineering & Security"
          headline="Production-Hardened Stack — Audited & Verified End to End"
          subtitle="Next.js 14.2.35 (TypeScript) · Tailwind CSS · Superlinked SIE · Supabase · NPCI UPI QR · Razorpay · jsPDF · Resend."
        >
          <div className="grid grid-cols-4 gap-4 mb-5">
            {[
              { val: "51 / 51", label: "Security, Rule & UPI QR Tests", ok: true },
              { val: "8+ Models", label: "Verified SIE Serverless Models", ok: false },
              { val: "13 APIs", label: "Zero-Trust Hardened Route Handlers", ok: false },
              { val: "20 OEMs", label: "Official Transparent Car Logos", ok: false },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-xl bg-white border border-[#DCD8CE] px-4 py-3.5"
              >
                <div
                  className={`font-mono text-[24px] font-bold tabular-nums ${
                    m.ok ? "text-[#15613C]" : "text-[#141413]"
                  }`}
                >
                  {m.val}
                </div>
                <div className="mt-1 text-[11.5px] text-[#5C5A54] leading-snug">{m.label}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-5">
            <div className="rounded-xl bg-white border border-[#DCD8CE] p-5">
              <div className="flex items-center gap-2 font-mono text-[10.5px] font-semibold tracking-[0.14em] text-[#C84B11]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>CYBERSECURITY &amp; INTEGRITY CONTROLS</span>
              </div>
              <ul className="mt-3 space-y-2.5 text-[11.8px] text-[#141413]">
                {[
                  "Sign-in required for private share-code joins & Supabase Bearer auth (401)",
                  "Zero-Trust Document Firewall: magic-byte, PDF JS, slot & injection checks (422)",
                  "Server-canonical pricing & NPCI UPI 1.6 validation (no unsigned mode=02)",
                  "HMAC-SHA256 approval tokens, 409 replay guard & permanent SOLD lock",
                  "Automated PII redaction (Aadhaar/PAN/phone) + explicit TEST/DEMO tagging",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#15613C] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-white border border-[#DCD8CE] p-5">
              <div className="font-mono text-[10.5px] font-semibold tracking-[0.14em] text-[#15613C]">
                INDIAN COMPLIANCE &amp; CONSUMER UTILITIES
              </div>
              <ul className="mt-3 space-y-2.5 text-[11.8px] text-[#141413]">
                {[
                  "Vahan Car Kundli for Indian & BH plates + 1st/2nd/3rd owner timeline",
                  "UPI QR within the ₹1L/day limit, bank-transfer details above it, QR PNG export",
                  "Official PDF & PNG receipts citing MV Act 1988 Sec. 50/51/157 & Rule 61",
                  "Dedicated 5th Receipt Tab for Broker, Buyer & Seller + Resend email",
                  "English · हिन्दी · मराठी UI, RC Paper / Matte Dark themes & offline fallback",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#15613C] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </SlideFrame>
      );

    case 10:
    default:
      return (
        <div className="relative w-full h-full bg-[#0E0E0D] text-[#F3F2EE] flex flex-col justify-between px-12 py-8 overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-[4px] bg-[#F0783E]" aria-hidden="true" />

          <div className="flex flex-col items-center text-center my-auto">
            <img
              src="/brand/gaadiclear-logo-dark.png"
              alt="GaadiClear"
              width={555}
              height={180}
              referrerPolicy="no-referrer"
              className="h-[88px] w-auto object-contain select-none"
            />
            <div className="mt-4 h-[3px] w-16 rounded-full bg-[#F0783E]" />

            <div className="mt-6">
              <HsrpPlate plate="RC · NOC · ESCROW" rightLabel="✓ CLEAR" rightTone="ok" dark />
            </div>

            <h2 className="mt-6 text-[32px] font-bold tracking-[-0.02em] text-[#F3F2EE] font-display">
              Safe Used-Car Deals Without the 15% Dealer Tax.
            </h2>
            <p className="mt-2.5 text-[14px] text-[#B4B2AA] max-w-[780px]">
              Ready for live demo across all 5 cases, Document Firewall, Instant UPI QR, Official
              PDF/PNG Receipts &amp; 51/51 verified tests.
            </p>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-4">
              {[
                { k: "GITHUB REPOSITORY", v: "github.com/VIHAR2212/gaadiclear-inferathon" },
                { k: "AI ENGINE", v: "Superlinked SIE Serverless (8+ Models)" },
                { k: "LICENSE", v: "Apache 2.0 · Open Source" },
              ].map((l) => (
                <div
                  key={l.k}
                  className="rounded-xl bg-[#1B1B19] border border-[#2C2B27] px-4 py-3"
                >
                  <div className="font-mono text-[9px] font-semibold tracking-[0.14em] text-[#F0783E]">
                    {l.k}
                  </div>
                  <div className="mt-1 text-[12px] font-semibold text-[#F3F2EE] truncate">
                    {l.v}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end font-mono text-[10px] font-semibold text-[#8C8A82]">
              10 / 10
            </div>
          </div>
        </div>
      );
  }
}

export default function PitchDeckPage() {
  const [current, setCurrent] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const payload = buildUpiPaymentUri({
      amountInr: 435000,
      dealId: "CASE1",
      registrationNumber: "MH12AB4589",
      payeeVpa: "gaadiclear.demo@upi",
      payeeName: "GaadiClear Escrow Demo",
    });
    if (!payload.valid) return;
    QRCode.toDataURL(payload.uri, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#141413", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setUpiQrDataUrl(url);
      })
      .catch(() => {
        // Non-blocking fallback
      });
    return () => {
      active = false;
    };
  }, []);

  const prevSlide = useCallback(() => {
    setCurrent((c) => Math.max(1, c - 1));
  }, []);

  const nextSlide = useCallback(() => {
    setCurrent((c) => Math.min(SLIDES.length, c + 1));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        nextSlide();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        prevSlide();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [nextSlide, prevSlide]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen restriction inside sandboxed iframes
    }
  };

  return (
    <div className="min-h-screen bg-[#121211] text-[#F3F2EE] flex flex-col">
      {/* Top Presenter Toolbar (hidden when printing) */}
      <header className="print:hidden border-b border-[#2C2B27] bg-[#161614] px-4 sm:px-6 h-14 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#2C2B27] bg-[#1B1B19] text-[12px] font-medium text-[#F3F2EE] hover:border-[#F0783E] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to App</span>
          </Link>
          <span className="hidden md:inline font-mono text-[11px] text-[#8C8A82] truncate">
            GaadiClear Pitch Deck · 16:9
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-lg border border-[#2C2B27] bg-[#1B1B19] overflow-hidden">
            <button
              type="button"
              onClick={prevSlide}
              disabled={current === 1}
              aria-label="Previous slide"
              className="h-8 w-8 inline-flex items-center justify-center hover:bg-[#232320] disabled:opacity-35 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 font-mono text-[11.5px] font-semibold tabular-nums text-[#F3F2EE]">
              {String(current).padStart(2, "0")} / {SLIDES.length}
            </span>
            <button
              type="button"
              onClick={nextSlide}
              disabled={current === SLIDES.length}
              aria-label="Next slide"
              className="h-8 w-8 inline-flex items-center justify-center hover:bg-[#232320] disabled:opacity-35 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#2C2B27] bg-[#1B1B19] text-[12px] font-medium text-[#B4B2AA] hover:text-[#F3F2EE] hover:border-[#43413B] transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Save PDF</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="hidden sm:inline-flex items-center justify-center h-8 w-8 rounded-lg border border-[#2C2B27] bg-[#1B1B19] text-[#B4B2AA] hover:text-[#F3F2EE] hover:border-[#43413B] transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <a
            href="/GaadiClear-Pitch-Deck.pptx"
            download="GaadiClear-Pitch-Deck.pptx"
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#F0783E] text-[#111110] text-[12px] font-semibold hover:bg-[#F58F5D] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download .PPTX</span>
          </a>
        </div>
      </header>

      {/* Active 16:9 Stage (interactive screen mode) */}
      <main className="print:hidden flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-5 gap-4">
        <div
          data-testid="pitch-slide-stage"
          className="w-full max-w-[1180px] aspect-[16/9] rounded-xl overflow-hidden border border-[#2C2B27] shadow-2xl"
        >
          {renderSlideContent(current, upiQrDataUrl)}
        </div>

        {/* Slide Switcher Strip */}
        <nav
          aria-label="Slide selector"
          className="w-full max-w-[1180px] flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1"
        >
          {SLIDES.map((s) => {
            const active = s.id === current;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setCurrent(s.id)}
                className={`px-3 py-1.5 rounded-lg border text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? "bg-[#2C1B12] border-[#F0783E] text-[#F3F2EE]"
                    : "bg-[#1B1B19] border-[#2C2B27] text-[#8C8A82] hover:text-[#F3F2EE] hover:border-[#43413B]"
                }`}
              >
                <span className="font-mono text-[10px] mr-1.5 opacity-75">
                  {String(s.id).padStart(2, "0")}
                </span>
                {s.label}
              </button>
            );
          })}
        </nav>
      </main>

      {/* Print-All Slides Layout (renders all 10 slides cleanly 1-per-page for PDF export) */}
      <div className="hidden print:block">
        {SLIDES.map((s) => (
          <section
            key={s.id}
            className="w-[100vw] h-[100vh] break-after-page overflow-hidden"
          >
            {renderSlideContent(s.id, upiQrDataUrl)}
          </section>
        ))}
      </div>
    </div>
  );
}
