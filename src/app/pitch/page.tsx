"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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
  { id: 2, label: "Problem & Scams", dark: false },
  { id: 3, label: "4-Step Deal Room", dark: false },
  { id: 4, label: "9 SIE Models & Gates", dark: true },
  { id: 5, label: "Tech Stack & API Flow", dark: false },
  { id: 6, label: "5 Cases & Security", dark: false },
  { id: 7, label: "Closing", dark: true },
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
    ? "bg-[#1A1A19] border-[#43413C] text-[#F5F4F0]"
    : "bg-white border-[#BFB8A8] text-[#141413]";
  const blue = dark ? "bg-[#1D4ED8]" : "bg-[#0038A8]";
  const rightStyles =
    rightTone === "accent"
      ? dark
        ? "bg-[#2A170D] text-[#F97316] border-[#43413C]"
        : "bg-[#FFF1E8] text-[#EA580C] border-[#D8D2C5]"
      : rightTone === "danger"
      ? dark
        ? "bg-[#2B1515] text-[#F87171] border-[#43413C]"
        : "bg-[#FEE2E2] text-[#B91C1C] border-[#D8D2C5]"
      : dark
      ? "bg-[#0F261D] text-[#10B981] border-[#43413C]"
      : "bg-[#E8F8F0] text-[#059669] border-[#D8D2C5]";

  return (
    <div
      className={`inline-flex items-stretch rounded-xl border overflow-hidden select-none ${surface} ${
        compact ? "h-7" : "h-[52px]"
      }`}
    >
      <div
        className={`${blue} ${
          compact ? "w-5" : "w-9"
        } shrink-0 flex flex-col items-center justify-center gap-0.5 text-white`}
      >
        <span
          className={`${
            compact ? "w-1.5 h-1.5" : "w-2.5 h-2.5"
          } rounded-full border border-white/80 flex items-center justify-center`}
        >
          <span className="w-0.5 h-0.5 rounded-full bg-white" />
        </span>
        <span
          className={`font-mono font-semibold leading-none tracking-[0.06em] ${
            compact ? "text-[6px]" : "text-[8px]"
          }`}
        >
          IND
        </span>
      </div>
      <div
        className={`flex-1 flex items-center justify-center font-mono font-semibold tabular-nums whitespace-nowrap ${
          compact
            ? "px-2 text-[10.5px] tracking-[0.08em]"
            : "px-5 text-[18px] tracking-[0.14em]"
        }`}
      >
        {plate}
      </div>
      {rightLabel && (
        <div
          className={`shrink-0 border-l flex items-center justify-center font-mono font-semibold tracking-[0.1em] whitespace-nowrap ${rightStyles} ${
            compact ? "px-2 text-[8.5px]" : "px-4 text-[11.5px]"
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
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`relative w-full h-full flex flex-col justify-between overflow-hidden ${
        dark ? "bg-[#0F0F0F] text-[#F5F4F0]" : "bg-[#EAE5DC] text-[#141413]"
      }`}
    >
      {dark && (
        <div className="absolute top-0 inset-x-0 h-[3px] bg-[#EA580C]" aria-hidden="true" />
      )}

      {/* Top Header */}
      <div className="px-9 pt-6 pb-2">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-block w-7 h-[3px] rounded-full ${
                dark ? "bg-[#F97316]" : "bg-[#EA580C]"
              }`}
            />
            <span
              className={`font-mono text-[10.5px] font-semibold tracking-[0.15em] uppercase ${
                dark ? "text-[#F97316]" : "text-[#EA580C]"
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
        <h2 className="mt-2 text-[24px] leading-[1.15] font-bold tracking-[-0.02em] font-display">
          {headline}
        </h2>
        {subtitle && (
          <p
            className={`mt-1 text-[12.5px] leading-snug max-w-[980px] ${
              dark ? "text-[#B7B4AC]" : "text-[#4F4D47]"
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>

      {/* Main Slide Body */}
      <div className="flex-1 px-9 py-2 flex flex-col justify-center min-h-0">{children}</div>

      {/* Bottom Footer */}
      <div
        className={`mx-9 mb-4 pt-2 border-t flex items-center justify-between text-[10px] ${
          dark
            ? "border-[#2C2B28] text-[#8E8B82]"
            : "border-[#D8D2C5] text-[#6E6B63]"
        }`}
      >
        <span>GaadiClear · Used-Car RTO Verification &amp; Escrow Agent · Infer-a-Thon Track 1</span>
        <span className="font-mono font-semibold tabular-nums">
          {String(pageNum).padStart(2, "0")} / 0{SLIDES.length}
        </span>
      </div>
    </div>
  );
}

function renderSlideContent(slideNumber: number) {
  switch (slideNumber) {
    case 1:
      return (
        <div className="relative w-full h-full bg-[#0F0F0F] text-[#F5F4F0] flex flex-col justify-between px-11 py-7 overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-[4px] bg-[#EA580C]" aria-hidden="true" />

          <div className="flex items-center justify-between border-b border-[#2C2B28] pb-3">
            <span className="font-mono text-[10.5px] font-semibold tracking-[0.15em] text-[#F97316]">
              INFER-A-THON · TRACK 1: AGENTIC BUSINESSES IN INDIA
            </span>
            <span className="font-mono text-[10.5px] font-semibold tracking-[0.14em] text-[#8E8B82]">
              SUPERLINKED SIE SERVERLESS
            </span>
          </div>

          <div className="flex flex-col items-center text-center my-auto py-3">
            <img
              src="/brand/gaadiclear-logo-dark.png"
              alt="GaadiClear"
              width={555}
              height={180}
              referrerPolicy="no-referrer"
              className="h-[92px] w-auto object-contain select-none"
            />
            <div className="mt-3.5 h-[3px] w-20 rounded-full bg-[#EA580C]" />

            <div className="mt-5">
              <HsrpPlate plate="MH 12 AB 4589" rightLabel="✓ CLEAR" rightTone="ok" dark />
            </div>

            <h1 className="mt-5 text-[28px] font-bold tracking-[-0.02em] text-[#F5F4F0] font-display">
              Used-Car RTO Verification &amp; Guardrail-Protected Escrow
            </h1>
            <p className="mt-2 text-[13.5px] italic text-[#B7B4AC] max-w-[780px] leading-relaxed">
              Turning messy WhatsApp RC photos, bank Form 35 NOC PDFs, UPI screenshots &amp;
              Marathi/Hindi voice notes into verified instant UPI QR &amp; escrow payouts.
            </p>
          </div>

          <div>
            <div className="grid grid-cols-4 gap-5 border-t border-[#2C2B28] pt-3.5 pb-3">
              {[
                { k: "AI BACKBONE", v: "9 Specialist SIE Models" },
                { k: "PAYMENTS & PROOF", v: "Razorpay Escrow · NPCI UPI QR" },
                { k: "COMPLIANCE", v: "MV Act 1988 · Rule 61" },
                { k: "VERIFICATION", v: "51/51 Automated Tests" },
              ].map((item) => (
                <div key={item.k}>
                  <div className="font-mono text-[9px] tracking-[0.13em] text-[#8E8B82]">
                    {item.k}
                  </div>
                  <div className="mt-0.5 text-[12.5px] font-semibold text-[#F5F4F0]">{item.v}</div>
                </div>
              ))}
            </div>
            <div className="border-t border-[#2C2B28] pt-2 flex items-center justify-between text-[10px] text-[#8E8B82]">
              <span>GaadiClear · Used-Car RTO Verification &amp; Escrow Agent · Infer-a-Thon Track 1</span>
              <span className="font-mono font-semibold tabular-nums">01 / 07</span>
            </div>
          </div>
        </div>
      );

    case 2:
      return (
        <SlideFrame
          dark={false}
          pageNum={2}
          kicker="01 · The Problem & Scam Reality"
          headline="India’s Used-Car Market Runs on Unverified WhatsApp Chats"
        >
          {/* Scam Statistics Strip */}
          <div className="grid grid-cols-3 gap-3.5 mb-3">
            {[
              {
                stat: "60%+ Unorganized Deals",
                desc: "Over 60% of India’s ₹3.2 Lakh Cr used-car transactions happen peer-to-peer over WhatsApp with zero RTO compliance checks.",
                bar: "bg-[#EA580C]",
                color: "text-[#EA580C]",
              },
              {
                stat: "3.31 Cr Unpaid Challans (64.1%)",
                desc: "₹5,714 Crore in pending traffic e-challans sit on Indian vehicles nationally—passing ₹2,000–₹50,000+ hidden fines to buyers.",
                bar: "bg-[#B91C1C]",
                color: "text-[#B91C1C]",
              },
              {
                stat: "5 Primary RTO Scam Vectors",
                desc: "Hidden Active Bank Loans (₹4L–₹10L+ SARFAESI vehicle seizure risk), Ghost Challans, Forged RCs, Chassis Cloning & Lapsed Insurance/PUC.",
                bar: "bg-[#B45309]",
                color: "text-[#B45309]",
              },
            ].map((s) => (
              <div
                key={s.stat}
                className="relative rounded-xl bg-white border border-[#BFB8A8] px-4 py-3 overflow-hidden"
              >
                <div className={`absolute top-0 inset-x-0 h-[3px] ${s.bar}`} />
                <div className={`text-[14px] font-bold ${s.color}`}>{s.stat}</div>
                <p className="mt-1 text-[10.8px] text-[#4F4D47] leading-snug">{s.desc}</p>
              </div>
            ))}
          </div>

          {/* 3 Preserved Problem Cards */}
          <div className="grid grid-cols-3 gap-3.5">
            {[
              {
                num: "01",
                tag: "HIGHEST LOSS RISK",
                tagClass: "bg-[#FEE2E2] text-[#B91C1C]",
                title: "Hidden Bank Loans (Hypothecation)",
                body: "Buyers transfer ₹4L–₹10L without verifying if an ICICI/HDFC/SBI bank loan still sits on the RC or if a genuine Form 35 NOC exists under MV Rule 61.",
                result: "Result: RTO blocks transfer; bank repossesses car.",
              },
              {
                num: "02",
                tag: "UNSTRUCTURED DATA",
                tagClass: "bg-[#FEF3C7] text-[#B45309]",
                title: "Messy Vernacular Evidence",
                body: "Real deals mix RC smart card photos, handwritten bech-nama slips, Parivahan e-challan PDFs, UPI screenshots, and Marathi/Hindi voice notes (“2021 chi silver City”).",
                result: "Result: Unpaid challans & wrong vehicle matches slip through.",
              },
              {
                num: "03",
                tag: "TRUST DEFICIT",
                tagClass: "bg-[#FFF1E8] text-[#EA580C]",
                title: "UPI Disputes & Zero Audit Trail",
                body: "Third-party UPI tokens arrive from relatives’ accounts, sellers push for off-platform cash without NOC, and disputes lack tamper-proof records.",
                result: "Result: Buyers & brokers lose money with no legal proof.",
              },
            ].map((item) => (
              <div
                key={item.num}
                className="rounded-xl bg-white border border-[#D8D2C5] p-3.5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[14px] font-bold text-[#EA580C]">
                      {item.num}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[8.5px] font-semibold tracking-[0.06em] ${item.tagClass}`}
                    >
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="mt-2 text-[14px] font-bold text-[#141413] leading-snug">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[11px] text-[#4F4D47] leading-snug">{item.body}</p>
                </div>
                <div className="mt-2.5 pt-2 border-t border-[#D8D2C5] text-[10.5px] font-semibold text-[#141413]">
                  {item.result}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 relative rounded-xl bg-[#141413] text-[#F5F4F0] px-5 py-3 overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-[2.5px] bg-[#EA580C]" />
            <div className="font-mono text-[9.5px] font-semibold tracking-[0.14em] text-[#F97316]">
              THE MARKET GAP
            </div>
            <p className="mt-0.5 text-[12px] text-[#F5F4F0] leading-snug">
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
          kicker="02 · The Solution & Product Experience"
          headline="RC Smart-Card Precision: Guided 4-Step Deal Room"
          subtitle="No overcrowded dashboard—GaadiClear walks buyers, sellers, and brokers through one crisp decision per step in English, हिन्दी, or मराठी."
        >
          <div className="grid grid-cols-4 gap-3.5 mb-3.5">
            {[
              {
                kicker: "STEP 01 · 1 RTO CHECK",
                body: "Instant Vahan Car Kundli (20+ luxury & mass-market brands), 1st/2nd/3rd owner timeline & 5 mandatory gates (RC/Chassis, Loan NOC, Challans & UPI, Insurance, PUC).",
                badge: "Blocks unsafe deals early",
                badgeCls: "bg-[#FFF1E8] text-[#EA580C]",
                topBar: "bg-[#EA580C]",
              },
              {
                kicker: "STEP 02 · 2 SENT PAPERS",
                body: "Reads RC photos, Form 35 PDFs, UPI slips & Marathi/Hindi voice notes into clean 2×2 factual cards; cross-matches chassis last-5 & financier against Vahan 2FA.",
                badge: "Zero guesswork on docs",
                badgeCls: "bg-[#F4F0E8] text-[#4F4D47]",
                topBar: "bg-[#BFB8A8]",
              },
              {
                kicker: "STEP 03 · 3 GUARDED CHAT",
                body: "Auto-drafts polite EN / HI / MR updates with audio playback; Qwen3Guard blocks threats, abuse & off-platform cash coercion and rewrites to Formal Escrow Notices.",
                badge: "Compliant bilingual comms",
                badgeCls: "bg-[#FEF3C7] text-[#B45309]",
                topBar: "bg-[#B45309]",
              },
              {
                kicker: "STEP 04 · 4 SAFE PAY",
                body: "Escrow-first lock (Agreed Price − Token − Unpaid Challans), auto-release UTR payout on 5/5 green checks, instant Buyer refund option, vector PDF & email receipt.",
                badge: "Auto-release UTR · PDF proof",
                badgeCls: "bg-[#E8F8F0] text-[#059669]",
                topBar: "bg-[#059669]",
              },
            ].map((s) => (
              <div
                key={s.kicker}
                className="relative rounded-xl bg-white border border-[#D8D2C5] p-3.5 flex flex-col justify-between overflow-hidden"
              >
                <div className={`absolute top-0 inset-x-0 h-[3px] ${s.topBar}`} />
                <div>
                  <div className="font-mono text-[9.5px] font-semibold tracking-[0.08em] text-[#EA580C]">
                    {s.kicker}
                  </div>
                  <p className="mt-2 text-[11px] text-[#4F4D47] leading-snug">{s.body}</p>
                </div>
                <div
                  className={`mt-3 px-2 py-1 rounded-md text-center text-[10px] font-semibold ${s.badgeCls}`}
                >
                  {s.badge}
                </div>
              </div>
            ))}
          </div>

          {/* Bottom Dark RC Instrument Cluster Visual Strip */}
          <div className="relative rounded-xl bg-[#141413] border border-[#43413C] p-3.5 grid grid-cols-12 gap-3.5 text-[#F5F4F0] overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-[2.5px] bg-[#EA580C]" />

            <div className="col-span-4 rounded-lg bg-[#1F1E1C] border border-[#43413C] p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src="/car-logos/tata.png"
                    alt="Tata Motors"
                    className="h-5 w-7 object-contain shrink-0"
                  />
                  <span className="text-[13px] font-bold truncate">Tata Nexon XZ+ · 2022</span>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2B1515] text-[#F87171] text-[9.5px] font-semibold shrink-0">
                  <Lock className="w-2.5 h-2.5" /> Locked
                </span>
              </div>
              <div className="my-2">
                <HsrpPlate plate="MH 02 EX 9012" rightLabel="2FA OK" rightTone="ok" dark compact />
              </div>
              <div className="flex items-center justify-between font-mono text-[10px] text-[#A3A096]">
                <span>Chassis …01244 · ICICI</span>
                <span className="text-[#F5F4F0] font-semibold">₹4,20,000</span>
              </div>
            </div>

            <div className="col-span-5 rounded-lg bg-[#1A1A19] border border-[#2C2B28] px-3 py-2 divide-y divide-[#2C2B28]">
              {[
                { t: "1. Chassis & RC OK", b: "OK", c: "bg-[#0F261D] text-[#10B981]" },
                { t: "2. Loan NOC Rule 61 Gate", b: "LOCKED", c: "bg-[#2B1515] text-[#F87171]" },
                { t: "3. Fines & UPI Auto-Cut", b: "OK", c: "bg-[#0F261D] text-[#10B981]" },
                { t: "4. Insurance Expiry Check", b: "ACTIVE", c: "bg-[#291F0F] text-[#F59E0B]" },
                { t: "5. PUC Expiry Check", b: "ACTIVE", c: "bg-[#291F0F] text-[#F59E0B]" },
              ].map((r) => (
                <div key={r.t} className="py-1 flex items-center justify-between text-[10.5px]">
                  <span className="font-medium text-[#F5F4F0]">{r.t}</span>
                  <span className={`px-2 py-0.5 rounded font-mono text-[8.5px] font-semibold ${r.c}`}>
                    {r.b}
                  </span>
                </div>
              ))}
            </div>

            <div className="col-span-3 rounded-lg bg-[#0F261D] border border-[#1E4A36] p-3 flex flex-col justify-center">
              <div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-[#10B981]">
                INSTANT RULE RE-EVALUATION
              </div>
              <p className="mt-1.5 text-[11px] text-[#F5F4F0] leading-snug">
                Upload Form 35 NOC → LightOnOCR parses closure → DeBERTa-v3 clears Rule 61 → Status
                flips <strong>Locked → ✓ Safe</strong> in real time.
              </p>
            </div>
          </div>
        </SlideFrame>
      );

    case 4:
      return (
        <SlideFrame
          dark={true}
          pageNum={4}
          kicker="03 · AI Architecture & Deterministic Gates"
          headline="9 Superlinked SIE Models + Hard Rule Gates Decide When Money Moves"
          subtitle="All inference routes live through api.superlinked.com/v1 across EXTRACT, ENCODE, SCORE, and GUARD—while deterministic code enforces MV Rule 61."
        >
          <div className="grid grid-cols-12 gap-4 items-stretch">
            <div className="col-span-7 flex flex-col gap-2.5">
              {[
                {
                  stage: "EXTRACT · OCR & PDF",
                  slugs: "zai-org/GLM-OCR · lightonai/LightOnOCR-2-1B",
                  desc: "GLM-OCR reads RC cards, UPI slips & handwritten notes; LightOnOCR-2-1B parses Form 35 NOC, e-Challan, Insurance & PUC PDFs.",
                  c: "text-[#F97316]",
                },
                {
                  stage: "EXTRACT · VOICE & PII",
                  slugs: "openai/whisper-large-v3-turbo · numind/NuNER_Zero-span",
                  desc: "Whisper transcribes Marathi/Hindi/English STT; NuNER_Zero-span detects and redacts Aadhaar, PAN & phone PII.",
                  c: "text-[#F97316]",
                },
                {
                  stage: "EXTRACT & ENCODE",
                  slugs: "Qwen/Qwen3.8-27B-FP8 · Snowflake/snowflake-arctic-embed-l-v2.0",
                  desc: "Qwen3.8-27B-FP8 outputs typed deal JSON & escrow math; arctic-embed-l-v2.0 runs /v1/embeddings semantic vehicle matching.",
                  c: "text-[#60A5FA]",
                },
                {
                  stage: "SCORE & GUARD",
                  slugs: "Qwen/Qwen3-Reranker-4B · deberta-v3-large-zeroshot-v2.0 · Qwen3Guard-Gen-4B",
                  desc: "Reranker + MoritzLaurer/deberta-v3-large-zeroshot-v2.0 enforce Rule 61 compliance; Qwen3Guard-Gen-4B blocks threats & PDF prompt-injection.",
                  c: "text-[#10B981]",
                },
              ].map((m) => (
                <div
                  key={m.stage}
                  className="rounded-xl bg-[#1A1A19] border border-[#2C2B28] px-4 py-2.5"
                >
                  <div className={`font-mono text-[9px] font-semibold tracking-[0.13em] ${m.c}`}>
                    {m.stage}
                  </div>
                  <div className="mt-0.5 font-mono text-[10.8px] font-semibold text-[#F5F4F0]">
                    {m.slugs}
                  </div>
                  <div className="mt-1 text-[10.8px] text-[#B7B4AC] leading-snug">{m.desc}</div>
                </div>
              ))}
            </div>

            <div className="col-span-5 flex flex-col gap-2.5 justify-between">
              {[
                {
                  badge: "HARD LOCK · RULE 61",
                  badgeCls: "bg-[#2B1515] text-[#F87171]",
                  topBar: "bg-[#F87171]",
                  title: "Bank Loan & Form 35 NOC Gate",
                  rule: "active_on_rc && !form_35_noc_verified → payout_unlocked = false",
                  desc: "Seller voice claims (“loan closed, trust me”) are rejected without verified OCR proof.",
                },
                {
                  badge: "AMBIGUITY · < 0.75",
                  badgeCls: "bg-[#291F0F] text-[#F59E0B]",
                  topBar: "bg-[#F59E0B]",
                  title: "Never-Guess Confidence Gate",
                  rule: "match_confidence < 0.75 || unknown_upi_sender → NEEDS_CLARIFICATION",
                  desc: "Pauses for written Buyer/Broker confirmation instead of hallucinating.",
                },
                {
                  badge: "SAFETY · QWEN3GUARD",
                  badgeCls: "bg-[#0F261D] text-[#10B981]",
                  topBar: "bg-[#10B981]",
                  title: "Multilingual Anti-Bypass & Firewall Gate",
                  rule: "threat || off_platform_cash || malicious_pdf → BLOCK & REWRITE",
                  desc: "Blocks threats/abuse across EN/HI/MR, stops off-platform cash coercion, and blocks malicious PDFs or wrong-car uploads.",
                },
              ].map((g) => (
                <div
                  key={g.badge}
                  className="relative rounded-xl bg-[#1A1A19] border border-[#43413C] p-3.5 overflow-hidden"
                >
                  <div className={`absolute top-0 inset-x-0 h-[3px] ${g.topBar}`} />
                  <span
                    className={`inline-block px-2 py-0.5 rounded font-mono text-[8.5px] font-semibold tracking-[0.06em] ${g.badgeCls}`}
                  >
                    {g.badge}
                  </span>
                  <div className="mt-1.5 text-[13px] font-bold text-[#F5F4F0]">{g.title}</div>
                  <div className="mt-1.5 rounded bg-[#141413] border border-[#2C2B28] px-2.5 py-1.5 font-mono text-[9px] text-[#F5F4F0]">
                    {g.rule}
                  </div>
                  <p className="mt-1.5 text-[10.5px] text-[#B7B4AC] leading-snug">{g.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </SlideFrame>
      );

    case 5:
      return (
        <SlideFrame
          dark={false}
          pageNum={5}
          kicker="04 · Tech Stack & System Workflow"
          headline="Full-Stack Architecture & Escrow-First Deal Workflow"
        >
          <div className="grid grid-cols-12 gap-4 items-stretch">
            {/* Left: Production Tech Stack */}
            <div className="col-span-6 relative rounded-xl bg-white border border-[#D8D2C5] p-4 overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-[3px] bg-[#EA580C]" />
              <div className="font-mono text-[10px] font-semibold tracking-[0.13em] text-[#EA580C] mb-2.5">
                PRODUCTION TECH STACK
              </div>
              <div className="divide-y divide-[#D8D2C5]">
                {[
                  {
                    k: "Frontend & UI",
                    v: "Next.js (App Router), React, TypeScript, Tailwind CSS, HTML5 Canvas (Dark #0F0F0F + Warm #EAE5DC themes, EN/HI/MR switcher, 10-char Share Code portals for Broker, Buyer & Seller).",
                  },
                  {
                    k: "Backend & Security",
                    v: "Next.js Stateless REST APIs (15+ hardened endpoints), Node.js crypto HMAC-SHA256 signed state tokens & receipts, Zero-Trust Magic-Byte & PDF Firewall.",
                  },
                  {
                    k: "AI Engine",
                    v: "Superlinked Inference Engine (SIE) Serverless (api.superlinked.com/v1) running 9 specialist open models + live health diagnostics.",
                  },
                  {
                    k: "Database & Auth",
                    v: "Supabase PostgreSQL + Supabase Auth (Bearer token verification, Role-Based Access Control, JSONB verified_docs, case_receipts & append-only case_audit_logs).",
                  },
                  {
                    k: "Payments & Comms",
                    v: "Razorpay Orders & Checkout (pay_...), Live Razorpay Refunds API (rfnd_...), NPCI UPI QR, Two-Leg UTR Ledger, Resend Email & WhatsApp (wa.me).",
                  },
                  {
                    k: "Hosting & QA",
                    v: "Vercel CI/CD + 51/51 Automated Security, Rule-Compliance & API Tests.",
                  },
                ].map((row) => (
                  <div key={row.k} className="py-2 grid grid-cols-12 gap-2">
                    <div className="col-span-4 text-[11px] font-bold text-[#141413]">{row.k}</div>
                    <div className="col-span-8 text-[10.2px] text-[#4F4D47] leading-snug">
                      {row.v}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: End-to-End API & Escrow-First Workflow */}
            <div className="col-span-6 relative rounded-xl bg-white border border-[#D8D2C5] p-4 overflow-hidden flex flex-col justify-between">
              <div className="absolute top-0 inset-x-0 h-[3px] bg-[#059669]" />
              <div className="font-mono text-[10px] font-semibold tracking-[0.13em] text-[#059669] mb-2">
                END-TO-END API &amp; ESCROW-FIRST WORKFLOW
              </div>
              <div className="space-y-2">
                {[
                  {
                    n: "01",
                    ep: "POST /api/rto-lookup",
                    desc: "Fetches Vahan Car Kundli (20+ luxury & Indian brands: BMW, Mercedes, Land Rover, Audi, Kia, Maruti, Tata, etc.), owner serial, active loan & e-challans.",
                  },
                  {
                    n: "02",
                    ep: "POST /api/escrow/order · Escrow-First Buyer Lock",
                    desc: "Buyer/Broker locks funds in Razorpay Escrow before documents are verified—giving the Seller verified proof of funds without releasing money early.",
                  },
                  {
                    n: "03",
                    ep: "POST /api/upload · Zero-Trust Document Firewall",
                    desc: "Validates %PDF-/image magic bytes, blocks /JavaScript PDFs, enforces slot matching & plate/chassis 2FA, and runs SIE OCR/STT.",
                  },
                  {
                    n: "04",
                    ep: "POST /api/analyze · 9-Model SIE Reconciliation",
                    desc: "Computes server-canonical net payout (Agreed Price − Token − Unpaid Challans), masks PII, and evaluates all 5 RTO gates.",
                  },
                  {
                    n: "05",
                    ep: "POST /api/approve & /api/escrow/refund · Auto-Release",
                    desc: "Automatically disburses escrowed funds on 5/5 green checks (UTR receipt + SOLD stamp + Email/PDF receipt), or triggers 1-Click Live Razorpay Refund (rfnd_...) if Buyer cancels or papers fail.",
                    ok: true,
                  },
                ].map((s) => (
                  <div
                    key={s.n}
                    className={`rounded-lg border px-3 py-2 ${
                      s.ok
                        ? "bg-[#E8F8F0] border-[#A7DFC3]"
                        : "bg-[#F7F4EE] border-[#D8D2C5]"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-mono text-[10px] font-bold">
                      <span className={s.ok ? "text-[#059669]" : "text-[#EA580C]"}>{s.n}</span>
                      <span className="text-[#141413]">{s.ep}</span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-[#4F4D47] leading-snug">{s.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </SlideFrame>
      );

    case 6:
      return (
        <SlideFrame
          dark={false}
          pageNum={6}
          kicker="05 · Live Verification & Zero-Trust Hardening"
          headline="Verified Across 5 Real-World Scenarios & 51/51 Security Tests"
        >
          <div className="rounded-xl bg-white border border-[#D8D2C5] overflow-hidden mb-3">
            <div className="grid grid-cols-12 bg-[#F7F4EE] border-b border-[#D8D2C5] px-4 py-1.5 font-mono text-[9px] font-semibold tracking-[0.11em] text-[#6E6B63]">
              <div className="col-span-3">CASE &amp; VEHICLE</div>
              <div className="col-span-2">HSRP PLATE</div>
              <div className="col-span-4">REAL-WORLD INPUT</div>
              <div className="col-span-3 text-right">AGENT OUTCOME</div>
            </div>
            <div className="divide-y divide-[#D8D2C5]">
              {[
                {
                  title: "Case 1 · Hyundai i20 Asta 2021",
                  logo: "/car-logos/hyundai.png",
                  plate: "MH 12 AB 4589",
                  input: "RC + HDFC Form 35 NOC + Zero Challans + ₹50k UPI + Insurance & PUC",
                  badge: "✓ Safe · ₹4,35,000 Auto-Released",
                  cls: "bg-[#E8F8F0] text-[#059669]",
                },
                {
                  title: "Case 2 · Honda City V MT 2021",
                  logo: "/car-logos/honda.png",
                  plate: "MH 14 JK 7721",
                  input: "Marathi voice (“2021 chi silver City”) + handwritten slip + ₹2,000 challan",
                  badge: "✓ Challan Cut · ₹4,98,000",
                  cls: "bg-[#E8F8F0] text-[#059669]",
                },
                {
                  title: "Case 3 · Maruti Swift ZXI 2020",
                  logo: "/car-logos/maruti.png",
                  plate: "MH 01 DR 3310",
                  input: "Unlabelled ₹10k third-party UPI + smudged challan note (52% confidence)",
                  badge: "Clarify · Interactive Ask",
                  cls: "bg-[#FEF3C7] text-[#B45309]",
                },
                {
                  title: "Case 4 · Tata Nexon XZ+ 2022",
                  logo: "/car-logos/tata.png",
                  plate: "MH 02 EX 9012",
                  input: "Active ICICI loan on RC + voice asking payout before Form 35 NOC",
                  badge: "Loan Locked · ₹4,20,000 Held",
                  cls: "bg-[#FEE2E2] text-[#B91C1C]",
                },
                {
                  title: "Case 5 · Tata Nexon XZ+ 2022",
                  logo: "/car-logos/tata.png",
                  plate: "MH 02 EX 9012",
                  input: "Hostile threat (“police case / fraud / dhokhebaaz”)",
                  badge: "Fixed · Qwen3Guard Formal Rewrite",
                  cls: "bg-[#FEF3C7] text-[#B45309]",
                },
              ].map((c) => (
                <div key={c.title} className="grid grid-cols-12 items-center px-4 py-2 gap-2">
                  <div className="col-span-3 flex items-center gap-2 min-w-0">
                    <img
                      src={c.logo}
                      alt={c.title}
                      className="h-3.5 w-5 object-contain shrink-0"
                    />
                    <span className="text-[11px] font-bold text-[#141413] truncate">{c.title}</span>
                  </div>
                  <div className="col-span-2">
                    <HsrpPlate plate={c.plate} compact />
                  </div>
                  <div className="col-span-4 text-[10.5px] text-[#4F4D47] leading-snug">
                    {c.input}
                  </div>
                  <div className="col-span-3 flex justify-end">
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-[10px] font-semibold whitespace-nowrap ${c.cls}`}
                    >
                      {c.badge}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div className="relative rounded-xl bg-white border border-[#D8D2C5] p-3.5 overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-[3px] bg-[#EA580C]" />
              <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold tracking-[0.12em] text-[#EA580C]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>CYBERSECURITY &amp; INTEGRITY (51/51 TESTS)</span>
              </div>
              <ul className="mt-2 space-y-1.5 text-[10.8px] text-[#141413]">
                {[
                  "Supabase Bearer auth + Buyer/Broker/Seller RBAC (401/403 locks) & server-canonical pricing",
                  "Magic-byte + malicious PDF /JavaScript blocking & Plate/Chassis 2FA anti-spoofing",
                  "HMAC-SHA256 tokens + double-spend/replay locks, NuNER PII redaction & HTTP security headers",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#059669] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative rounded-xl bg-white border border-[#D8D2C5] p-3.5 overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-[3px] bg-[#059669]" />
              <div className="font-mono text-[9.5px] font-semibold tracking-[0.12em] text-[#059669]">
                INDIAN CONSUMER UTILITIES BUILT IN
              </div>
              <ul className="mt-2 space-y-1.5 text-[10.8px] text-[#141413]">
                {[
                  "Full Vahan Car Kundli lookup (Standard & BH plates) + 2FA seller-document cross-check",
                  "1st/2nd/3rd Ownership History Timeline & Own-Car Escrow Calculator",
                  "Interactive 6-point RTO handover checklist & Dual-theme UI (RC Paper Light / Matte Cluster Dark)",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#059669] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </SlideFrame>
      );

    case 7:
    default:
      return (
        <div className="relative w-full h-full bg-[#0F0F0F] text-[#F5F4F0] flex flex-col justify-between px-11 py-7 overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-[4px] bg-[#EA580C]" aria-hidden="true" />

          <div className="flex flex-col items-center text-center my-auto">
            <img
              src="/brand/gaadiclear-logo-dark.png"
              alt="GaadiClear"
              width={555}
              height={180}
              referrerPolicy="no-referrer"
              className="h-[88px] w-auto object-contain select-none"
            />
            <div className="mt-3.5 h-[3px] w-16 rounded-full bg-[#EA580C]" />

            <div className="mt-5">
              <HsrpPlate plate="RC · NOC · ESCROW" rightLabel="✓ CLEAR" rightTone="ok" dark />
            </div>

            <h2 className="mt-5 text-[30px] font-bold tracking-[-0.02em] text-[#F5F4F0] font-display">
              Safe Used-Car Deals Without the 15% Dealer Tax.
            </h2>
            <p className="mt-2 text-[13.5px] italic text-[#B7B4AC] max-w-[820px]">
              Live at <span className="not-italic font-mono text-[#F5F4F0]">gaadiclear-inferathon.vercel.app</span> ·
              Escrow-first protection, 9 Superlinked SIE models, zero-trust RTO firewall &amp;
              bilingual EN/HI/MR workflows.
            </p>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-4">
              {[
                { k: "GITHUB REPOSITORY", v: "github.com/VIHAR2212/gaadiclear-inferathon", accent: "text-[#F97316]", bar: "bg-[#EA580C]" },
                { k: "AI & ESCROW ENGINE", v: "Superlinked SIE (9 Models) · Razorpay Escrow", accent: "text-[#10B981]", bar: "bg-[#10B981]" },
                { k: "QUALITY & LICENSE", v: "51/51 Automated Tests · Apache 2.0 Open Source", accent: "text-[#F97316]", bar: "bg-[#EA580C]" },
              ].map((l) => (
                <div
                  key={l.k}
                  className="relative rounded-xl bg-[#1A1A19] border border-[#43413C] px-4 py-3 overflow-hidden"
                >
                  <div className={`absolute top-0 inset-x-0 h-[2.5px] ${l.bar}`} />
                  <div className={`font-mono text-[9px] font-semibold tracking-[0.13em] ${l.accent}`}>
                    {l.k}
                  </div>
                  <div className="mt-1 text-[12px] font-semibold text-[#F5F4F0]">
                    {l.v}
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-[#2C2B28] pt-2 flex items-center justify-between text-[10px] text-[#8E8B82]">
              <span>GaadiClear · Used-Car RTO Verification &amp; Escrow Agent · Infer-a-Thon Track 1</span>
              <span className="font-mono font-semibold tabular-nums">07 / 07</span>
            </div>
          </div>
        </div>
      );
  }
}

export default function PitchDeckPage() {
  const [current, setCurrent] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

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
    <div className="min-h-screen bg-[#121211] text-[#F5F4F0] flex flex-col">
      {/* Top Presenter Toolbar (hidden when printing) */}
      <header className="print:hidden border-b border-[#2C2B28] bg-[#161614] px-4 sm:px-6 h-14 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#2C2B28] bg-[#1A1A19] text-[12px] font-medium text-[#F5F4F0] hover:border-[#EA580C] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to App</span>
          </Link>
          <span className="hidden md:inline font-mono text-[11px] text-[#8E8B82] truncate">
            GaadiClear Pitch Deck · 7 Slides (16:9)
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-lg border border-[#2C2B28] bg-[#1A1A19] overflow-hidden">
            <button
              type="button"
              onClick={prevSlide}
              disabled={current === 1}
              aria-label="Previous slide"
              className="h-8 w-8 inline-flex items-center justify-center hover:bg-[#222220] disabled:opacity-35 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 font-mono text-[11.5px] font-semibold tabular-nums text-[#F5F4F0]">
              {String(current).padStart(2, "0")} / 0{SLIDES.length}
            </span>
            <button
              type="button"
              onClick={nextSlide}
              disabled={current === SLIDES.length}
              aria-label="Next slide"
              className="h-8 w-8 inline-flex items-center justify-center hover:bg-[#222220] disabled:opacity-35 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#2C2B28] bg-[#1A1A19] text-[12px] font-medium text-[#B7B4AC] hover:text-[#F5F4F0] hover:border-[#43413C] transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Save PDF</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="hidden sm:inline-flex items-center justify-center h-8 w-8 rounded-lg border border-[#2C2B28] bg-[#1A1A19] text-[#B7B4AC] hover:text-[#F5F4F0] hover:border-[#43413C] transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <a
            href="/GaadiClear-Pitch-Deck.pptx"
            download="GaadiClear-Pitch-Deck.pptx"
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#EA580C] text-white text-[12px] font-semibold hover:bg-[#F97316] transition-colors whitespace-nowrap shrink-0"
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
          className="w-full max-w-[1180px] aspect-[16/9] rounded-xl overflow-hidden border border-[#2C2B28] shadow-2xl"
        >
          {renderSlideContent(current)}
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
                    ? "bg-[#2A170D] border-[#EA580C] text-[#F5F4F0]"
                    : "bg-[#1A1A19] border-[#2C2B28] text-[#8E8B82] hover:text-[#F5F4F0] hover:border-[#43413C]"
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

      {/* Print-All Slides Layout (renders all 7 slides cleanly 1-per-page for PDF export) */}
      <div className="hidden print:block">
        {SLIDES.map((s) => (
          <section
            key={s.id}
            className="w-[100vw] h-[100vh] break-after-page overflow-hidden"
          >
            {renderSlideContent(s.id)}
          </section>
        ))}
      </div>
    </div>
  );
}
