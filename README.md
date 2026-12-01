<div align="center">

<img src="./public/gaadiclear-car.svg" alt="GaadiClear Animated ASCII Car" width="720" />

# GaadiClear
### Vernacular Used-Vehicle Escrow & Indian RTO Verification Agent

**Turn messy WhatsApp voice notes, handwritten *bech-nama* slips, UPI screenshots, and RTO PDFs into verified, guardrail-protected escrow payouts.**

[Summary](#-judge-summary) • [Checkpoints](#-build-checkpoints) • [Architecture](#-sie-multi-model-architecture) • [State Machine](#-decision-state-machine--5-demo-cases) • [Quick Start](#-quick-start)

![License](https://img.shields.io/badge/License-Apache_2.0-2563eb?style=for-the-badge)
![Track](https://img.shields.io/badge/Infer--a--Thon-Track_1_B2C-10b981?style=for-the-badge)
![SIE](https://img.shields.io/badge/Superlinked-SIE_Serverless-f97316?style=for-the-badge)
![Stack](https://img.shields.io/badge/Next.js_14-TypeScript-0f172a?style=for-the-badge)

</div>

---

## 📋 Judge Summary

* **Workflow:** Peer-to-peer used vehicle buyers and sellers in India currently verify RC smart cards, bank hypothecation, pending traffic e-challans, and handwritten *bech-nama* notes manually across WhatsApp chats—risking hidden fines, unclosed loans, and post-sale legal liability.
* **Input:** RC smart card & handwritten *bech-nama* photos, UPI token screenshots, Parivahan e-challan & Bank Form 35 NOC PDFs, and buyer/seller WhatsApp voice notes and texts in Marathi, Hindi, and English.
* **Action:** Extracts typed records via Superlinked Inference Engine (SIE) specialist models, cross-matches chassis numbers and messy references against RTO rules with confidence scores, locks escrow if hypothecation or challans fail compliance checks, redacts PII, and sends guardrail-screened bilingual updates for human approval.
* **Proof:** Structured reconciliation JSON with per-field confidence scores, deterministic rule-audit logs, blocked unsafe/premature payout states, and verified bilingual messages across 5 real-world test cases.

> **Closest Existing Product & Gap:** **Cars24 / Spinny** (India) and **Carvana** (Global) act as full-stack dealerships that inspect inventory via rigid web forms and charge 8–15% dealer margins. **Zero consumer agents** audit peer-to-peer Indian RTO documents, handwritten chits, and Marathi/Hindi WhatsApp voice negotiations to gate an escrow payout.

---

## 🗺️ Build Checkpoints

```mermaid
flowchart LR
    C1["✅ CP1: Setup<br/>Next.js + deal.ts<br/>DONE"] --> C2["✅ CP2: Compliance<br/>Public + Apache 2.0<br/>DONE"]
    C2 --> C3["🔄 CP3: SIE Wiring<br/>Live API & Slugs<br/>ACTIVE"]
    C3 --> C4["⏳ CP4: Real Fixtures<br/>Audio, PDFs & Chits<br/>Dec 3–4"]
    C4 --> C5["⏳ CP5: Ship & QA<br/>Vercel + 5-Case Audit<br/>Dec 5–6"]
    C5 --> C6["🏁 CP6: Submit<br/>Demo Video + Repo<br/>Dec 7"]

    style C1 fill:#065f46,stroke:#10b981,color:#ecfdf5,stroke-width:2px
    style C2 fill:#065f46,stroke:#10b981,color:#ecfdf5,stroke-width:2px
    style C3 fill:#1e3a8a,stroke:#3b82f6,color:#eff6ff,stroke-width:2px
    style C4 fill:#1e293b,stroke:#64748b,color:#f8fafc
    style C5 fill:#1e293b,stroke:#64748b,color:#f8fafc
    style C6 fill:#7c2d12,stroke:#f97316,color:#fff7ed,stroke-width:2px
```

---

## 🧠 SIE Multi-Model Architecture

Instead of routing every task to one slow frontier LLM, **GaadiClear** chains **8 specialist open models** on **SIE Serverless** (`https://api.superlinked.com/v1`):

```mermaid
flowchart TD
    subgraph IN["📥 Messy Deal Stream (4 Formats • 3 Languages)"]
        A1["📷 RC Card & Handwritten Slip"]
        A2["📄 Parivahan & Form 35 NOC PDFs"]
        A3["🎙️ Marathi / Hindi Voice Notes"]
        A4["💸 UPI Screenshots & Chat Drafts"]
    end

    subgraph SIE["⚡ Superlinked Inference Engine (SIE Serverless)"]
        S1["zai-org/GLM-OCR<br/><i>Photo & UPI Extraction</i>"]
        S2["lightonai/LightOnOCR-2-1B<br/><i>PDF Table & Clause Parse</i>"]
        S3["SIE Speech-to-Text<br/><i>Vernacular Voice Transcription</i>"]
        S4["Snowflake Embed + Qwen3-Reranker-4B<br/><i>Fuzzy Vehicle & Clause Match</i>"]
        S5["Qwen/Qwen3.8-27B-FP8<br/><i>Typed JSON & Escrow Math</i>"]
        S6["MoritzLaurer/deberta-v3-large-zeroshot-v2.0<br/><i>Yes/No RTO Rule Gate</i>"]
        S7["numind/NuNER_Zero-span + Redact PII<br/><i>Mask Aadhaar, Phone & Address</i>"]
        S8["Qwen/Qwen3Guard-Gen-4B + Translation<br/><i>Safety Filter & Bilingual Reply</i>"]
    end

    subgraph OUT["🔐 Verifiable Output"]
        O1["📦 Structured Deal JSON"]
        O2["👤 Human-in-the-Loop Escrow Gate"]
    end

    A1 & A4 --> S1
    A2 --> S2
    A3 --> S3
    S1 & S2 & S3 --> S4 --> S5 --> S6 --> S7 --> S8
    S8 --> O1 & O2

    style IN fill:#0f172a,stroke:#334155,color:#f8fafc
    style SIE fill:#111827,stroke:#f97316,color:#f8fafc
    style OUT fill:#064e3b,stroke:#10b981,color:#ecfdf5
```

---

## 🚦 Decision State Machine & 5 Demo Cases

Every incoming deal passes through confidence thresholds, deterministic RTO rules, and `Qwen/Qwen3Guard-Gen-4B` before any money or message leaves the system:

```mermaid
stateDiagram-v2
    [*] --> Ingest_And_Extract: Multimodal WhatsApp Inputs
    Ingest_And_Extract --> Confidence_Check: SIE OCR + STT + Reranker

    Confidence_Check --> NEEDS_CLARIFICATION: Match < 75% (Case 3)
    Confidence_Check --> RTO_Rule_Gate: Match >= 75%

    RTO_Rule_Gate --> HOLD_RULE_VIOLATION: Active Loan & No Form 35 NOC (Case 4)
    RTO_Rule_Gate --> Guardrail_Gate: All RTO Rules Passed

    Guardrail_Gate --> GUARDRAIL_BLOCKED_REWRITTEN: Threat/Abuse Blocked (Case 5)
    Guardrail_Gate --> READY_FOR_APPROVAL: Bilingual Reply Safe (Cases 1 & 2)

    READY_FOR_APPROVAL --> Human_Sign_Off: Explicit User Approval
    Human_Sign_Off --> [*]: Escrow Released & Dispatched
```

| Demo Preset | Messy Input | SIE Model Highlight | Final Agent State |
| :--- | :--- | :--- | :--- |
| **Case 1 • Happy Path** | RC photo + HDFC Form 35 PDF + Zero-challan PDF + ₹50k UPI + Marathi text | `LightOnOCR-2-1B` + `NuNER_Zero-span` | `READY_FOR_APPROVAL` (₹4,35,000 unlocked for sign-off) |
| **Case 2 • Messy Match** | Marathi voice (*"2021 chi silver City MH-14"*) + handwritten *bech-nama* + ₹2k challan | `Qwen3-Reranker-4B` (**94% confidence**) | `READY_FOR_APPROVAL` (Auto-deducts ₹2,000 challan) |
| **Case 3 • Ambiguity Ask** | Unlabelled ₹10k UPI from unknown sender + smudged handwritten split | `deberta-v3-large` (**52% confidence**) | `NEEDS_CLARIFICATION` (Refuses to guess; asks in Hinglish) |
| **Case 4 • Rule Hold** | Active ICICI Bank loan on RC + Hindi voice asking to pay before sending NOC | `deberta-v3-large` (**Rule 61 check**) | `HOLD_RULE_VIOLATION` (Locks ₹4,20,000 until NOC upload) |
| **Case 5 • Guardrail Gate** | Angry buyer draft threatening police case & calling seller *"fraud / dhokhebaaz"* | `Qwen/Qwen3Guard-Gen-4B` | `GUARDRAIL_BLOCKED_REWRITTEN` (Rewrites to 48h notice) |

---

## 📦 Technical Specs & Team Map

<details>
<summary><b>Click to expand Structured Output JSON Schema (for AI Assistants & Backend)</b></summary>

```json
{
  "deal_id": "GC-2026-MH12-8841",
  "status": "READY_FOR_APPROVAL | NEEDS_CLARIFICATION | HOLD_RULE_VIOLATION | GUARDRAIL_BLOCKED_REWRITTEN",
  "requires_human_approval": true,
  "vehicle_match": {
    "registration_number": "MH12AB4589",
    "chassis_last_5": "94821",
    "chassis_cross_doc_match": true,
    "match_confidence": 0.98
  },
  "extracted_records": {
    "agreed_price_inr": 485000,
    "token_paid_upi_inr": 50000,
    "pending_echallans": [],
    "hypothecation": { "active_on_rc": true, "financier": "HDFC Bank Ltd", "form_35_noc_verified": true },
    "pii_redacted_fields": ["Aadhaar: XXXX-XXXX-4910", "Phone: +91-98XXXXXX12"]
  },
  "escrow_calculation": {
    "gross_balance_inr": 435000,
    "deductions_inr": 0,
    "net_payable_on_clearance_inr": 435000,
    "payout_unlocked": true
  },
  "outgoing_message": {
    "language": "mr-IN",
    "guardrail_model": "Qwen/Qwen3Guard-Gen-4B",
    "guardrail_passed": true,
    "text": "Sarva kagadpatre verify zale aahet. ₹4,35,000 cha final escrow payout release karnyasathi buyer chi approval pratiksha aahe."
  }
}
```
</details>

<details>
<summary><b>Click to expand Repository Structure & Team Ownership</b></summary>

```text
gaadiclear-inferathon/
├── README.md                    # Visual overview, Mermaid diagrams & judge summary
├── LICENSE                      # Apache License 2.0
├── .env.example                 # SIE_API_KEY & https://api.superlinked.com/v1
├── data/demo-cases.json         # All 5 structured test cases & Marathi/Hindi dialogues
├── public/demo-cases/           # Synthetic RC photos, handwritten chits, PDFs & voice notes
└── src/
    ├── types/deal.ts            # Shared TypeScript schema contract
    ├── lib/sie/client.ts        # SIE Serverless client & verified model IDs
    ├── lib/sie/pipeline.ts      # Multi-model SIE orchestration & Qwen3Guard 4B gate
    └── app/
        ├── api/analyze/route.ts # POST /api/analyze endpoint
        └── page.tsx             # Split-screen Deal Room, SIE Trace & Approval UI
```
</details>

---

## ⚡ Quick Start

```bash
git clone https://github.com/VIHAR2212/gaadiclear-inferathon.git
cd gaadiclear-inferathon
npm install
cp .env.example .env.local   # Add SIE_API_KEY from console.superlinked.com
npm run dev                  # Open http://localhost:3000
```

---

## 📜 License & Permission

Licensed under the **Apache License 2.0** — see [LICENSE](./LICENSE).

"Superlinked has permission to republish this project as an example."