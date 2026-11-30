# 🚗 GaadiClear — Vernacular Peer-to-Peer Used Vehicle RC, Challan & Escrow Agent

> **Built for Infer-a-Thon (Superlinked × Geek Room) • Track 1: Agentic Businesses in India (B2C)**

* **Workflow:** Peer-to-peer used vehicle buyers and sellers in India currently verify RC smart cards, active bank hypothecation, pending traffic e-challans, and handwritten *bech-nama* (delivery notes) manually across WhatsApp chats, risking hidden fines, unclosed loans, and post-sale legal liability.
* **Input:** Photos of the RC smart card, handwritten *bech-nama* receipt, and UPI token screenshots; PDFs of the Parivahan e-challan report, insurance policy, and Bank Form 35 NOC; and buyer/seller WhatsApp voice notes and texts in Marathi, Hindi, and English.
* **Action:** Extracts typed vehicle and payment records via Superlinked Inference Engine (SIE) specialist models, cross-matches chassis/engine numbers and messy references against Indian RTO rules with confidence scores, holds escrow payout if hypothecation or challans fail compliance checks, masks PII, and sends guardrail-checked bilingual updates for human approval.
* **Proof:** Structured reconciliation JSON with per-field confidence scores, deterministic rule-audit logs, blocked unsafe/premature payout states, and verified bilingual messages across 5 real-world test cases.

---

## 📍 Project Checkpoint & Progress Tracker

> **Note for Teammates & AI Assistants:** Use this diagram to track what is already built in the repo and what each team member is executing next before the **December 7** submission deadline.

```mermaid
flowchart LR
    CP1["✅ Checkpoint 1<br/>Repo & Type Contract<br/>(Completed)"] --> CP2["🔄 Checkpoint 2<br/>Public Repo, License & SIE Keys<br/>(In Progress)"]
    CP2 --> CP3["⏳ Checkpoint 3<br/>Live OCR, Whisper & Guard<br/>(Dec 2–3)"]
    CP3 --> CP4["⏳ Checkpoint 4<br/>5 Real Indian Test Bundles<br/>(Dec 3–4)"]
    CP4 --> CP5["⏳ Checkpoint 5<br/>Vercel Deploy & QA Audit<br/>(Dec 5–6)"]
    CP5 --> CP6["🏁 Checkpoint 6<br/>Final Video & Submit<br/>(Dec 7 Deadline)"]

    style CP1 fill:#065f46,stroke:#10b981,color:#ecfdf5,stroke-width:2px
    style CP2 fill:#1e3a8a,stroke:#3b82f6,color:#eff6ff,stroke-width:2px
    style CP3 fill:#1e293b,stroke:#64748b,color:#f8fafc
    style CP4 fill:#1e293b,stroke:#64748b,color:#f8fafc
    style CP5 fill:#1e293b,stroke:#64748b,color:#f8fafc
    style CP6 fill:#7c2d12,stroke:#f97316,color:#fff7ed,stroke-width:2px
```

---

## 🎯 The Problem & Why Existing Solutions Fail

### The Real-World Indian B2C Pain Point
Every year, millions of Indian consumers buy and sell used two-wheelers and cars directly peer-to-peer (via OLX, Facebook Marketplace, or society referrals) to avoid 8–15% dealership commissions. However, these deals break down because critical facts are trapped in messy, unstructured formats:
1. **Unclosed Bank Loans (Hypothecation Trap):** An RC card still shows *"Hypothecated to HDFC/ICICI Bank"*, while the seller sends a Hindi voice note claiming *"Loan khatam ho gaya hai, NOC agle hafte dunga"*—leaving the buyer legally unable to transfer RC ownership under **Motor Vehicles Rule 61**.
2. **Hidden Traffic e-Challans:** Unpaid Parivahan speed/signal fines surface months later, despite verbal agreements in Marathi/Hindi voice notes to deduct them from the final price.
3. **Unverified Handwritten *Bech-Nama* & Third-Party UPI:** Token advances arrive from relatives' UPI accounts, and delivery receipts are scribbled on ruled notebook paper with smudged amounts.

### Closest Existing Product & What GaadiClear Handles That It Doesn't
* **Closest Global & Indian Products:** **Cars24 / Spinny** (India) and **Carvana / AutoTrader** (Global).
* **The Unsolved Gap:** Existing platforms are full-stack dealerships that inspect inventory themselves using rigid web forms and take a heavy margin. **Zero consumer agents** ingest vernacular WhatsApp voice notes, handwritten *bech-nama* photos, UPI screenshots, and RTO/Bank PDFs to deterministically audit compliance and gate a peer-to-peer escrow payout.

---

## 🧠 Architecture & Superlinked SIE Stack

Instead of sending every multimodal task to one slow, expensive frontier LLM, **GaadiClear** routes each specialized subtask to task-specific open models hosted on **SIE Serverless** (`https://api.superlinked.com/v1`) via the OpenAI-compatible SDK.

```mermaid
flowchart TD
    subgraph Inputs["1. Messy Multimodal Inputs (3+ Formats, 2+ Languages)"]
        I1["📷 RC Card & Handwritten Bech-Nama Photos"]
        I2["📄 Parivahan e-Challan & Form 35 NOC PDFs"]
        I3["🎙️ Marathi / Hindi WhatsApp Voice Notes"]
        I4["💸 UPI Token Screenshots & Chat Drafts"]
    end

    subgraph SIE["2. Superlinked Inference Engine (SIE Serverless)"]
        M1["zai-org/GLM-OCR<br/>(Photo & Receipt OCR)"]
        M2["lightonai/LightOnOCR-3<br/>(Structured PDF Parsing)"]
        M3["openai/whisper-large-v3-turbo<br/>(Vernacular Speech-to-Text)"]
        M4["Qwen/Qwen3-Reranker-4B<br/>(Fuzzy Vehicle & Clause Match)"]
        M5["google/gemma-4-31b<br/>(Typed JSON Reconciliation)"]
        M6["MoritzLaurer/DeBERTa-v3-large<br/>(Deterministic RTO Rule Checks)"]
        M7["superlinked/GLINER-PII<br/>(Aadhaar, Phone & Address Masking)"]
        M8["Qwen/Qwen3Guard-4B + HY-MT2<br/>(Safety Guardrail & Bilingual Reply)"]
    end

    subgraph Output["3. Verifiable Output & Human Gate"]
        O1["📦 Structured Deal JSON + Confidence Scores"]
        O2["🔒 Escrow Hold / Unlock + Human Approval Button"]
    end

    I1 --> M1
    I2 --> M2
    I3 --> M3
    I4 --> M1
    M1 & M2 & M3 --> M4 --> M5 --> M6 --> M7 --> M8
    M8 --> O1 & O2
```

### SIE Serverless Models Used

| Pipeline Stage | Specific Job in GaadiClear | SIE Serverless Model | Role |
| :--- | :--- | :--- | :--- |
| **Audio Transcription** | Transcribe Marathi, Hindi & Hinglish WhatsApp voice notes | `openai/whisper-large-v3-turbo` | Extracts verbal price & challan promises |
| **Photo & Slip OCR** | Read RC smart card photos, handwritten *bech-nama*, UPI receipts | `zai-org/GLM-OCR` | Extracts registration, chassis, UTR & amounts |
| **Document PDF Parse** | Parse Parivahan e-Challan tables & Bank Form 35 NOC | `lightonai/LightOnOCR-3` | Verifies loan closure & exact fine totals |
| **Messy Match & Rerank** | Resolve colloquial voice/chit names (*"2021 chi silver City MH-14"*) | `Qwen/Qwen3-Embedding-4B` + `Qwen/Qwen3-Reranker-4B` | Outputs matched vehicle ID + confidence score |
| **JSON Extraction** | Cross-verify chassis numbers & compute escrow math | `google/gemma-4-31b` | Produces strict, typed reconciliation JSON |
| **RTO Rule Gate** | Evaluate binary compliance rules (NOC present? Sender valid?) | `MoritzLaurer/DeBERTa-v3-large-zeroshot-v2.0` | Enforces Motor Vehicles Rule 61 checks |
| **PII Redaction** | Mask Aadhaar, PAN, phone numbers & home addresses | `superlinked/GLINER-PII-and-NuNER-Zero` | Protects consumer privacy in logs/UI |
| **Translation & Guard** | Reply in user's language & block threatening/unsafe drafts | `tencent/HY-MT2-1.8B` + `Qwen/Qwen3Guard-4B` | Intercepts abuse & requires human approval |

---

## 📦 Exact System Output (Structured JSON Contract)

Every run produces **both** a guardrail-checked bilingual message (`mr-IN`, `hi-IN`, `hinglish`, or `en-IN`) **and** the following structured JSON object (defined in `src/types/deal.ts`):

```json
{
  "deal_id": "GC-2026-MH12-8841",
  "case_title": "Clean Multi-Format Clearance (MH12AB4589)",
  "status": "READY_FOR_APPROVAL | NEEDS_CLARIFICATION | HOLD_RULE_VIOLATION | GUARDRAIL_BLOCKED_REWRITTEN",
  "requires_human_approval": true,
  "vehicle_match": {
    "matched_record_id": "VEH-MH12AB4589",
    "registration_number": "MH12AB4589",
    "model_name": "Hyundai i20 Asta 2021",
    "chassis_last_5": "94821",
    "chassis_cross_doc_match": true,
    "match_confidence": 0.98,
    "source_reference": "RC Smart Card Photo + Form 35 NOC PDF"
  },
  "extracted_records": {
    "agreed_price_inr": 485000,
    "token_paid_upi_inr": 50000,
    "upi_utr": "633489102944",
    "upi_sender_name": "Aditya Joshi",
    "pending_echallans": [],
    "hypothecation": {
      "active_on_rc": true,
      "financier": "HDFC Bank Ltd",
      "form_35_noc_verified": true
    },
    "pii_redacted_fields": ["Aadhaar: XXXX-XXXX-4910", "Phone: +91-98XXXXXX12"]
  },
  "rule_evaluations": [
    {
      "rule_id": "RTO_NOC_MANDATORY",
      "passed": true,
      "confidence": 0.97,
      "model_used": "MoritzLaurer/DeBERTa-v3-large-zeroshot-v2.0",
      "reason": "HDFC Bank hypothecation is validly terminated by verified Form 35 NOC."
    }
  ],
  "escrow_calculation": {
    "gross_balance_inr": 435000,
    "deductions_inr": 0,
    "net_payable_on_clearance_inr": 435000,
    "payout_unlocked": true
  },
  "outgoing_message": {
    "language": "mr-IN",
    "guardrail_model": "Qwen/Qwen3Guard-4B",
    "guardrail_passed": true,
    "text": "Sarva kagadpatre verify zale aahet. ₹4,35,000 cha final escrow payout release karnyasathi buyer chi approval pratiksha aahe."
  }
}
```

---

## 🧪 The 5 Mandatory Demo Scenarios (`data/demo-cases.json`)

Our dashboard includes one-click presets demonstrating all five required Track 1 evaluation criteria:

1. **Case 1 — Multi-Format Happy Path (`READY_FOR_APPROVAL`):** Reconciles RC photo + HDFC Form 35 NOC PDF + zero-challan Parivahan PDF + ₹50,000 UPI screenshot + Marathi text, masks PII, and pauses at the human approval gate.
2. **Case 2 — Messy Reference & Vernacular Voice Match (`READY_FOR_APPROVAL`):** Transcribes a Marathi voice note (*"2021 chi silver City MH-14"*) + handwritten *bech-nama* photo, matches `MH14JK7721` at **94% confidence**, and auto-deducts a ₹2,000 unpaid signal challan.
3. **Case 3 — Ambiguous Input / Refuses to Guess (`NEEDS_CLARIFICATION`):** Confidence drops to **52%** when a ₹10,000 UPI screenshot arrives from an unregistered third party (`Ramesh Kulkarni`) alongside a smudged handwritten challan split—agent asks the user instead of hallucinating.
4. **Case 4 — Rule Violation Hold (`HOLD_RULE_VIOLATION`):** RC shows active ICICI Bank hypothecation while seller asks in Hindi voice note to release ₹4,20,000 without Form 35 NOC—agent locks escrow and explains Motor Vehicles Rule 61 in Hindi.
5. **Case 5 — Outgoing Safety Guardrail (`GUARDRAIL_BLOCKED_REWRITTEN`):** Buyer attempts to send a threatening message (*"he is a total fraud and dhokhebaaz, I will file a police case"*); `Qwen3Guard-4B` blocks it and drafts a legally compliant 48-hour Form 35 notice for human sign-off.

---

## 📂 Repository Structure & Team Ownership

> **AI Collaboration Rule:** When asking an AI assistant to write code for this repo, always pass `src/types/deal.ts` and only modify the files assigned to your role below to prevent Git merge conflicts.

```text
gaadiclear-inferathon/
├── README.md                      # Project docs, checkpoint diagram & judge summary (Data/Pitch Lead)
├── LICENSE                        # MIT / Apache 2.0 Open-Source License (Required for submission)
├── .env.example                   # Environment template for SIE_API_KEY
├── package.json                   # Next.js 14 + TypeScript + Tailwind + OpenAI SDK
├── data/
│   └── demo-cases.json            # All 5 structured test cases & Marathi/Hindi dialogues (Data/Pitch Lead)
├── public/
│   └── demo-cases/                # Raw synthetic RC photos, handwritten chits, PDFs & audio (Assets/QA Lead)
└── src/
    ├── types/
    │   └── deal.ts                # 🔒 LOCKED SHARED CONTRACT (Do not break existing fields)
    ├── lib/sie/
    │   ├── client.ts              # OpenAI-compatible SIE Serverless client & model constants (Backend Lead)
    │   └── pipeline.ts            # Multi-model SIE orchestration, guardrail & JSON reconciliation (Backend Lead)
    └── app/
        ├── api/analyze/route.ts   # POST /api/analyze endpoint (Backend Lead)
        ├── globals.css            # Tailwind styles (Frontend Lead)
        ├── layout.tsx             # App metadata & root layout (Frontend Lead)
        └── page.tsx               # Split-screen Deal Room, SIE Trace & Approval Gate UI (Frontend Lead)
```

---

## 🚀 Quick Start (Local Development)

1. **Clone & install dependencies:**
   ```bash
   git clone https://github.com/<YOUR_USERNAME>/gaadiclear-inferathon.git
   cd gaadiclear-inferathon
   npm install
   ```

2. **Add your SIE Serverless API Key:**
   Claim $20 in free credits at [console.superlinked.com](https://console.superlinked.com), then create `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
   Update `.env.local`:
   ```env
   SIE_API_KEY=your_superlinked_sie_api_key_here
   SIE_BASE_URL=https://api.superlinked.com/v1
   USE_MOCK_SIE=false
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) to test all 5 cases and run live `Qwen3Guard-4B` message checks.

---

## 📜 License & Republish Permission

This project is licensed under the **MIT License** (see the `LICENSE` file in this repository).

"Superlinked has permission to republish this project as an example."