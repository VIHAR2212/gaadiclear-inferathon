**Workflow:** Peer-to-peer used-car deals in India happen over messy WhatsApp threads—mixing RC smart card photos, bank Form 35 NOC PDFs, UPI token screenshots, traffic e-challan slips, and Hindi/Marathi voice notes—leaving buyers and brokers exposed to active bank loans, hidden fines, and third-party payment disputes.  
**Input:** RC & *bech-nama* photos, UPI screenshots, Parivahan e-challan, Bank Form 35 NOC, Insurance & PUC PDFs, plus buyer/seller voice notes and chat drafts in English, Hindi, Hinglish, and Marathi.  
**Action:** Orchestrates specialized Superlinked Inference Engine (SIE) Serverless models for OCR, regional STT, vehicle matching, structured extraction, zero-shot rule checks, PII redaction, and outgoing message safety—enforcing deterministic Indian RTO compliance gates before human-approved Razorpay escrow release.  
**Proof:** 4-step guided deal workflow across 5 end-to-end demo cases, tamper-proof per-case audit logs, downloadable PDF & email receipts, HMAC-SHA256 stateless verification, and **52/52 passing automated security and rule-engine tests** (`npm test`).

---

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/brand/gaadiclear-logo-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./public/brand/gaadiclear-logo-light.png" />
  <img src="./public/brand/gaadiclear-logo-light.png" alt="GaadiClear — गाड़ीClear" width="320" />
</picture>

### Used-Vehicle RTO Verification & Guardrail-Protected Escrow Agent for India

**Turn messy WhatsApp voice notes, RC photos, UPI receipts, and bank NOC PDFs into verified, human-approved escrow payouts.**

[Why GaadiClear](#-why-gaadiclear) • [Key Features](#-key-features) • [SIE Architecture](#-sie-multi-model-architecture) • [Demo Cases](#-decision-state-machine--5-demo-cases) • [Security](#-security--compliance-controls) • [API & Setup](#-quick-start)

![License](https://img.shields.io/badge/License-Apache_2.0-141413?style=for-the-badge)
![Track](https://img.shields.io/badge/Infer--a--Thon-Track_1_India-C84B11?style=for-the-badge)
![SIE](https://img.shields.io/badge/Superlinked-SIE_Serverless-0038A8?style=for-the-badge)
![Next.js](https://img.shields.io/badge/Next.js_14.2-TypeScript-15613C?style=for-the-badge)
![Tests](https://img.shields.io/badge/Tests-52%2F52_Passing-15613C?style=for-the-badge)

</div>

---

## Why GaadiClear?

Used-car marketplaces like **Cars24** and **Spinny** operate as full-stack dealerships with rigid inspection forms and 8–15% margins. Most used vehicles in India are still traded peer-to-peer or through local brokers over WhatsApp.

**GaadiClear** bridges that gap without replacing how Indians negotiate:
- Reads real-world vernacular inputs (Marathi/Hindi voice notes, handwritten *bech-nama* slips, UPI screenshots, RTO & bank PDFs).
- Enforces **deterministic Motor Vehicles Rule 61 gates**—never unlocking escrow payout when hypothecation is active without a verified Form 35 NOC or when vehicle match confidence falls below `0.75`.
- Screens every outgoing buyer/seller message through a multilingual safety and anti-fraud guardrail before it can be sent.

---

## Key Features

- **4-Step Guided Deal Workflow (`RTO → Papers → Chat → Pay`)**: Clean, low-clutter verification flow in **English, हिन्दी, and मराठी**, designed around Indian HSRP number plates, RC smart cards, and a dual-theme UI (**RC Paper** light mode and **Matte Instrument Cluster** dark mode).
- **5 Mandatory Compliance Checks**: Automated cross-verification of **Chassis & RC**, **Bank Loan / Form 35 NOC**, **Traffic e-Challans & UPI Sender**, **Vehicle Insurance Policy**, and **PUC Certificate** (with 1-click sample document testing in demo mode).
- **Private Multi-Party Deal Rooms (10-Char Share Codes)**: Create custom deals backed by Supabase and invite Buyers or Sellers via `GC...` share codes with strict **Broker / Buyer / Seller** role separation.
- **Tamper-Proof Per-Case Audit Logs**: Append-only audit trail (`PUT`/`PATCH`/`DELETE` blocked with `405`) visible to deal participants with IST timestamps and automatic `VERIFIED_MATCH`, `DEAL_MISMATCH`, and `FRAUD_ALERT` verdicts.
- **Razorpay Test Escrow, PDF Summaries & Official Receipts**: Test UPI escrow locking with timing-safe HMAC-SHA256 verification, replay protection, vector PDF audit downloads (`jsPDF`), and email receipt dispatch via Resend.
- **Vahan Car Kundli, Ownership Timeline & Own-Car Calculator**: Instant lookup for standard Indian and Bharat (`BH`) plates, 2FA seller-document comparison, ownership transfer history, and interactive RTO transfer checklist.
- **8-Model SIE Diagnostics & Offline Fallback**: Built-in live health prober for all SIE Serverless models plus seamless deterministic fallback (`USE_MOCK_SIE=true` or absent API keys) so demos never fail.

---

## SIE Multi-Model Architecture

Rather than routing every document, voice note, and compliance check to a single slow frontier LLM, **GaadiClear** orchestrates specialized open models through **Superlinked Inference Engine (SIE) Serverless** (`https://api.superlinked.com/v1`):

```mermaid
flowchart TD
    subgraph IN["Messy Deal Inputs (Photos • PDFs • Audio • Chat)"]
        A1["RC Smart Card & Handwritten Slip"]
        A2["Parivahan Challan, Form 35 NOC, Insurance & PUC PDFs"]
        A3["Marathi / Hindi Voice Notes"]
        A4["UPI Token Screenshots & Draft Messages"]
    end

    subgraph SIE["Superlinked Inference Engine (SIE Serverless)"]
        S1["zai-org/GLM-OCR<br/>Photo & UPI Receipt OCR"]
        S2["lightonai/LightOnOCR-2-1B<br/>PDF & Table Document OCR"]
        S3["openai/whisper-large-v3-turbo<br/>Marathi / Hindi / Hinglish STT"]
        S4["snowflake-arctic-embed-l-v2.0 + Qwen3-Reranker-4B<br/>Fuzzy Vehicle & Reference Matching"]
        S5["Qwen/Qwen3.8-27B-FP8<br/>Structured JSON, Escrow Math & Localization"]
        S6["deberta-v3-large-zeroshot-v2.0<br/>Deterministic RTO & Loan Rule Checks"]
        S7["numind/NuNER_Zero-span<br/>PII Detection & Redaction"]
        S8["Qwen/Qwen3Guard-Gen-4B<br/>Outgoing Threat & Escrow-Bypass Guardrail"]
    end

    subgraph OUT["Verifiable Output & Controls"]
        O1["Deterministic Rule Engine & Escrow Ledger"]
        O2["Tamper-Proof Audit Logs + HMAC-SHA256 Receipts"]
        O3["Human-in-the-Loop Razorpay Escrow Release"]
    end

    A1 & A4 --> S1
    A2 --> S2
    A3 --> S3
    S1 & S2 & S3 --> S4 --> S5 & S6 & S7 & S8
    S5 & S6 & S7 & S8 --> O1 --> O2 & O3
```

### Verified SIE Serverless Models

| Stage | Model Slug | Purpose |
| :--- | :--- | :--- |
| **Photo / Receipt OCR** | `zai-org/GLM-OCR` | Extracts registration, chassis, UPI UTR, and handwritten notes from images |
| **PDF / Document OCR** | `lightonai/LightOnOCR-2-1B` | Parses Form 35 NOC, Parivahan e-Challan, Insurance, and PUC PDFs |
| **Regional Voice STT** | `openai/whisper-large-v3-turbo` | Transcribes Marathi, Hindi, Hinglish, and English voice notes |
| **Semantic Embedding** | `Snowflake/snowflake-arctic-embed-l-v2.0` | Generates dense embeddings for messy vehicle & document references |
| **Cross-Match Reranker** | `Qwen/Qwen3-Reranker-4B` | Scores vehicle-to-document alignment against the `0.75` confidence gate |
| **Structured Reasoning** | `Qwen/Qwen3.8-27B-FP8` | Produces typed `DealAnalysisResult` JSON, escrow math, and multilingual replies |
| **Deterministic Rule Gate** | `MoritzLaurer/deberta-v3-large-zeroshot-v2.0` | Zero-shot verification of hypothecation closure and challan compliance |
| **PII Redaction** | `numind/NuNER_Zero-span` | Identifies and masks Aadhaar, PAN, and phone numbers in logs and outputs |
| **Safety Guardrail** | `Qwen/Qwen3Guard-Gen-4B` | Blocks threats, harassment, forged-doc requests, and escrow-bypass coercion |

---

## Decision State Machine & 5 Demo Cases

Every deal passes through confidence thresholds, deterministic Indian RTO invariants (`src/lib/rules/rto-engine.ts`), and `Qwen/Qwen3Guard-Gen-4B` before payout or messaging is unlocked:

```mermaid
stateDiagram-v2
    [*] --> Ingest_And_Extract: Multimodal Deal Artifacts
    Ingest_And_Extract --> Confidence_Gate: SIE OCR + STT + Reranker

    Confidence_Gate --> NEEDS_CLARIFICATION: Confidence < 0.75 (Case 3)
    Confidence_Gate --> RTO_Rule_Gate: Confidence >= 0.75

    RTO_Rule_Gate --> HOLD_RULE_VIOLATION: Active Loan Without Form 35 NOC (Case 4)
    RTO_Rule_Gate --> Guardrail_Gate: All Mandatory RTO Rules Clear

    Guardrail_Gate --> GUARDRAIL_BLOCKED_REWRITTEN: Unsafe or Bypass Draft Rewritten (Case 5)
    Guardrail_Gate --> READY_FOR_APPROVAL: Verified Safe Reply (Cases 1 & 2)

    READY_FOR_APPROVAL --> Human_Sign_Off: Explicit Broker/Buyer Approval (HMAC-SHA256)
    Human_Sign_Off --> [*]: Escrow Released Once & Receipt Logged
```

| Demo Case | Vehicle | Scenario | Final State |
| :--- | :--- | :--- | :--- |
| **Case 1 · All Papers Clear** | `MH 12 AB 4589` · Hyundai i20 Asta 2021 | RC photo + HDFC Form 35 NOC + zero-challan PDF + ₹50,000 UPI + Insurance & PUC | `READY_FOR_APPROVAL` (₹4,35,000 ready for sign-off) |
| **Case 2 · Marathi Voice + Slip** | `MH 14 JK 7721` · Honda City V MT 2021 | Marathi voice note + handwritten *bech-nama* + ₹2,000 pending challan | `READY_FOR_APPROVAL` (Auto-deducts ₹2,000 fine → ₹4,98,000) |
| **Case 3 · Unknown UPI + Note** | `MH 01 DR 3310` · Maruti Swift ZXI 2020 | Unlabelled ₹10,000 third-party UPI + smudged challan split note | `NEEDS_CLARIFICATION` (Interactive split & sender confirmation) |
| **Case 4 · Bank Loan Pending** | `MH 02 EX 9012` · Tata Nexon XZ+ 2022 | Active ICICI Bank hypothecation on RC without Form 35 NOC | `HOLD_RULE_VIOLATION` (Locks ₹4,20,000 until Form 35 NOC uploaded) |
| **Case 5 · Rude Message Fixed** | `MH 02 EX 9012` · Tata Nexon XZ+ 2022 | Hostile draft with police threats / abusive wording | `GUARDRAIL_BLOCKED_REWRITTEN` (Rewritten to compliant escrow notice) |

---

## Security & Compliance Controls

- **Server-owned verification (signed evidence)**: RC / Form 35 NOC / Insurance / PUC flags are set only by `/api/upload` after the document firewall passes. Each verified document gets an HMAC attestation bound to the deal (and demo sandbox) and the SHA-256 of its content. Flags sent by a browser, `analysisJson`, `loanCleared` and roles are ignored, so a seller cannot self-attest a NOC.
- **Deal-level double-spend guard**: one release per deal (deterministic receipt id + `SOLD` status), not per token. Escrow vs direct settlement is decided by a server-signed funding proof.
- **Server-computed amounts**: escrow orders charge the server's net payable; demo order IDs are HMAC-bound to deal and amount; live payments are re-fetched from Razorpay and checked against `notes.deal_id`, status and amount.
- **Server-composed receipts**: `/api/receipts/send` only dispatches receipts the server signed in `/api/approve` or `/api/escrow/verify`; `/api/receipts/verify` detects any edited receipt.
- **Per-browser demo sandbox**: `src/middleware.ts` gives each browser an httpOnly `gc_sbx` cookie; uploads, resets, logs and payouts on Cases 1-5 never leak between judges.
- **Identity**: random per-session demo IDs (the shared `demo-judge-gaadiclear` ID is rejected), email confirmation on sign-up, rate limits on paid SIE calls, sign-up, receipts and payments. Run `supabase/security-hardening.sql` for unique receipt keys, append-only ledgers and RLS.
- **Honest data labels**: Vahan Kundli data is simulated from the plate number and labelled as such in the UI and API (`simulated: true`).


- **Zero-Trust Identity & RBAC**: When Supabase is configured, API routes require a verified Bearer session token and reject unsigned user ID spoofing (`401`). Private custom deals, audit logs, and payout receipts are strictly isolated to deal participants (`403` for strangers), and Sellers are blocked server-side from releasing escrow (`403`).
- **Server-Canonical Pricing & Rule Invariants**: `/api/analyze` and `/api/upload` resolve canonical server-stored deal records before evaluating terms, preventing client-side price tampering. Payout can never unlock when active hypothecation lacks a verified Form 35 NOC or match confidence is below `0.75`.
- **Upload Hardening**: Every uploaded file is checked for valid magic-byte signatures (`%PDF-`, PNG, JPEG, GIF, WebP, BMP) and screened against embedded active content (`<html`, `<script`, `<svg`, `<iframe>`, `javascript:`). Raw `.txt` uploads cannot clear PDF/photo-only NOC or challan gates.
- **Anti-Tamper Audit Trail & Escrow Replay Protection**: Case logs enforce server-side verdict priority (preventing callers from downgrading `FRAUD_ALERT` or `DEAL_MISMATCH` to `VERIFIED_MATCH`). Escrow verification validates INR bounds, verifies timing-safe HMAC-SHA256 signatures, and blocks duplicate replays (`409`).
- **Multilingual Guardrail + Anti-Bypass Screening**: Blocks harassment, police threats, obfuscated spellings (`f.i.r`, `f r a u d`), Devanagari abuse, forged-document requests, and off-platform cash/UPI escrow bypass coercion, logging the authoritative server verdict.
- **PII Redaction & HTTP Security Headers**: Automatically masks Aadhaar, PAN, and Indian phone numbers across deal summaries and blocked drafts; serves `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` headers via Next.js `14.2.35`.

---

## API Reference & Repository Structure

<details>
<summary><b>API Routes (13 Endpoints)</b></summary>

| Endpoint | Methods | Description |
| :--- | :--- | :--- |
| `/api/analyze` | `POST` | Runs the SIE pipeline, deterministic RTO engine, and guardrail check; returns `DealAnalysisResult` + signed `dealStateToken` |
| `/api/upload` | `POST` | Validates and ingests uploaded RC/NOC/Challan/Insurance/PUC images, PDFs, or audio clips |
| `/api/approve` | `GET`, `POST` | Verifies stateless HMAC-SHA256 approval tokens, enforces RBAC & double-spend guards, and returns audit receipts |
| `/api/cases` | `GET`, `POST`, `PATCH`, `DELETE` | CRUD for private custom deal cases with built-in Case 1–5 protection and participant isolation |
| `/api/cases/join` | `POST` | Joins a private deal as Buyer or Seller using a 10-character `GC...` share code |
| `/api/case-logs` | `GET`, `POST` | Append-only per-case audit trail (`PUT`/`PATCH`/`DELETE` return `405`) |
| `/api/escrow/order` & `/api/razorpay/order` | `POST` | Creates Razorpay Test Mode escrow orders (with offline mock fallback) |
| `/api/escrow/verify` | `POST` | Verifies Razorpay HMAC-SHA256 payment signatures with INR bounds & replay guard |
| `/api/receipts/verify` | `POST` | Verifies an audit receipt's HMAC-SHA256 signature (tamper check) |
| `/api/receipts/send` | `POST` | Sends official deal & payout email receipts via Resend (with graceful fallback preview) |
| `/api/rto-lookup` | `GET` | Resolves Vahan Car Kundli, RTO office metadata, and ownership history for Indian & `BH` plates |
| `/api/sie-health` | `GET` | Probes all 8 verified SIE Serverless models (cached for 15s in live mode) |
| `/api/auth/signup` | `POST` | Validates and registers accounts via Supabase Auth |

</details>

<details>
<summary><b>Repository Structure</b></summary>

```text
gaadiclear-inferathon/
├── README.md                          # Project overview, architecture, API reference & setup
├── LICENSE                            # Apache License 2.0
├── .env.example                       # Environment variable template
├── next.config.mjs                    # Security headers & Next.js configuration
├── data/demo-cases.json               # 5 real-world Indian used-car demo scenarios
├── public/brand/                      # Theme-aware GaadiClear logos & app icons
└── src/
    ├── types/deal.ts                  # Shared DealAnalysisResult TypeScript contract
    ├── app/
    │   ├── api/                       # 13 Next.js Route Handlers (SIE, escrow, cases, logs, receipts)
    │   ├── globals.css                # Light ("RC Paper") & Dark ("Matte Cluster") design tokens
    │   ├── layout.tsx                 # Fonts, theme hydration script & metadata
    │   └── page.tsx                   # 4-step Deal Room, My Car, RTO List & History views
    ├── components/                    # 25 modular UI components (ApprovalGate, CaseLogsPanel, etc.)
    └── lib/
        ├── sie/                       # client.ts, extractors.ts, matcher.ts, pipeline.ts
        ├── rules/rto-engine.ts        # Deterministic Motor Vehicles Rule 61 invariants & PII redaction
        ├── audit/store.ts             # Signed approval tokens, double-spend & replay protection
        ├── cases/                     # Custom deal validation, share codes, RBAC & search
        ├── db/                        # Supabase admin/browser clients & verified actor resolution
        ├── escrow/razorpay.ts         # Razorpay Test Mode order & HMAC signature verification
        ├── logs/case-logs.ts          # Append-only case log verdict engine & IST formatting
        ├── pdf/audit-summary-pdf.ts   # Vector PDF audit summary generator (jsPDF)
        ├── receipts/email-receipts.ts # Official receipt formatter & Resend email integration
        ├── rto/                       # Vahan Kundli, plate lookup & ownership history timeline
        ├── i18n/translations.ts       # English, Hindi & Marathi UI copy
        └── security-and-rules.test.ts # 52 automated unit, rule-engine & security regression tests
```

</details>

---

## Environment Variables

GaadiClear runs **out of the box with zero keys** using deterministic offline fallback mode. Add any of the following variables to `.env.local` to enable live integrations:

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `SIE_API_KEY` | Optional | Superlinked Inference Engine API key from `console.superlinked.com` |
| `SIE_BASE_URL` | Optional | Defaults to `https://api.superlinked.com/v1` |
| `USE_MOCK_SIE` | Optional | Set `"true"` to force deterministic demo fallback even if `SIE_API_KEY` is present |
| `APPROVAL_SECRET` | **Required in production** | Server secret for HMAC-SHA256 approval & deal-state tokens |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional | Supabase project URL for persistent custom deals, logs, receipts & auth |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | Supabase public anon key for client authentication |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-only Supabase service key for verified API operations |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Optional | Razorpay Test Mode key ID for live test UPI checkout |
| `RAZORPAY_KEY_SECRET` | Optional | Razorpay Test Mode key secret for HMAC-SHA256 payment verification |
| `SIGNUP_AUTO_CONFIRM_EMAIL` | Optional | `"true"` skips email confirmation on sign-up (closed demos only) |
| `RESEND_API_KEY` | Optional | Resend API key for dispatching official email receipts |
| `RECEIPT_FROM_EMAIL` | Optional | Verified sender address for Resend email receipts |

---

## Quick Start

```bash
git clone https://github.com/VIHAR2212/gaadiclear-inferathon.git
cd gaadiclear-inferathon
npm install
cp .env.example .env.local   # Optional: add SIE_API_KEY, Supabase, Razorpay, or Resend keys
npm run dev                  # Open http://localhost:3000
```

### Verification Commands

```bash
npx tsc --noEmit             # TypeScript type-check (0 errors)
npm test                     # Run all 52 rule-engine, guardrail & security tests
npm run build                # Production Next.js build
```

---

## License & Permission

Licensed under the **Apache License 2.0** — see [LICENSE](./LICENSE).

> "Superlinked has permission to republish this project as an example."