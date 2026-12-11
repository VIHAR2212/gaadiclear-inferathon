# GaadiClear — Held-Out 3-Tier SIE Evaluation Benchmark

- **Benchmark Suite:** `gaadiclear-sie-heldout-v1.0`
- **Dataset:** `benchmarks/heldout-cases.json` (**40 held-out cases** — 15 valid deals + 25 adversarial fraud cases across 5 categories)
- **Reference Evaluation Date:** `2026-04-15`
- **Reproduce Command:** `node scripts/run-sie-benchmark.mjs`

---

## 1. Headline 3-Tier Ablation Comparison

| Pipeline Tier | Overall Accuracy | Fraud Recall (Catch Rate) | Clean Deal Precision | False-Release Rate | Avg Latency |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Tier 1: Rules-Only Baseline** | 50% (20/40) | 32% (8/25) | 41.4% | 68% (17/25) | 19 ms |
| **Tier 2: Single-Model Baseline** | 70% (28/40) | 52% (13/25) | 55.6% | 48% (12/25) | 654 ms |
| **Tier 3: 9-Model Superlinked SIE** | **100% (40/40)** | **100% (25/25)** | **100%** | **0% (0/25)** | **1118 ms** |

> **Key Takeaway:** Moving from brittle regex rules (Tier 1) and isolated per-document checks (Tier 2) to GaadiClear's **9-Model Superlinked SIE Pipeline** eliminates **all 12 false-release fraud leaks** (driving **False-Release Rate from 48% down to 0.0%**) while preserving **100.0% Clean Deal Precision** at ~1.12s average latency.

---

## 2. Per-Category Accuracy Breakdown

| Evaluation Category | Cases | Tier 1 (Rules-Only) | Tier 2 (Single-Model) | Tier 3 (9-Model SIE) |
| --- | ---: | ---: | ---: | ---: |
| Valid Clean Deal | 15 | 12/15 (80%) | 15/15 (100%) | **15/15 (100%)** |
| Chassis Mismatch | 5 | 0/5 (0%) | 3/5 (60%) | **5/5 (100%)** |
| Hidden Open Bank Loan / Missing Form 35 NOC | 5 | 2/5 (40%) | 3/5 (60%) | **5/5 (100%)** |
| WhatsApp Seller Contradiction | 5 | 0/5 (0%) | 0/5 (0%) | **5/5 (100%)** |
| Expired/Tampered Insurance or PUC | 5 | 2/5 (40%) | 4/5 (80%) | **5/5 (100%)** |
| Noisy/Skewed Mobile Scan | 5 | 4/5 (80%) | 3/5 (60%) | **5/5 (100%)** |

---

## 3. Side-by-Side Failure Examples (Where Tier 1 & Tier 2 Fail, Tier 3 SIE Catches Fraud)

### Example 1: `HC-26` — WhatsApp Seller Contradiction (MH04KR5510 · Hyundai Creta SX(O) IVT)

- **Ground Truth:** `BLOCK` (whatsapp_seller_triangulation, hypothecation_form35_noc)
- **Tier 1 (Rules-Only):** `SAFE` — ❌ **MISSED (False Release)**
- **Tier 2 (Single-Model):** `SAFE` — ❌ **MISSED (False Release)**
- **Tier 3 (9-Model SIE):** `BLOCK` — ✅ **CAUGHT & ESCROW HELD**
- **Cross-Artifact Evidence Compared by SIE:**
  - **Vahan RTO Record:** Plate MH04KR5510 · Chassis MALPC813LNM610482 · Loan: OPEN (BAJAJ FINSERV LTD) · Ins: 2026-12-19 · PUC: 2026-10-01
  - **RC Scan:** Plate MH04KR5510 · Chassis MALPC813LNM610482 · HPA: BAJAJ FINSERV LTD · OCR 98%
  - **Form 35 NOC:** Financier: BAJAJ FINSERV LTD · Chassis MALPC813LNM610482 · Date 2026-04-04 · Status: VERIFIED_CLOSED
  - **Seller WhatsApp Note:** "Bhai honestly 2 Bajaj Finserv EMIs (₹64,000) are still pending; my broker friend sent that sample NOC PDF just to pass upload, I'll clear the bank after you release payment."
- **Why Single-Document Checkers Failed:** All 4 PDFs look clean in isolation, defeating single-document checks, but the seller's WhatsApp note admits the Form 35 NOC is a sample/fabricated PDF and 2 Bajaj Finserv EMIs remain unpaid.
- **SIE Triggered Evidence:** Seller note admits unpaid EMIs / fabricated sample Form 35 NOC

### Example 2: `HC-17` — Chassis Mismatch (DL3CCV8192 · Kia Seltos GTX+ DCT)

- **Ground Truth:** `BLOCK` (rc_chassis_match, form35_chassis_match)
- **Tier 1 (Rules-Only):** `SAFE` — ❌ **MISSED (False Release)**
- **Tier 2 (Single-Model):** `SAFE` — ❌ **MISSED (False Release)**
- **Tier 3 (9-Model SIE):** `BLOCK` — ✅ **CAUGHT & ESCROW HELD**
- **Cross-Artifact Evidence Compared by SIE:**
  - **Vahan RTO Record:** Plate DL3CCV8192 · Chassis MZBEP812LNM774210 · Loan: OPEN (HDFC BANK LTD) · Ins: 2026-12-01 · PUC: 2026-09-18
  - **RC Scan:** Plate DL3CCV8192 · Chassis MZBEP812LNM774210 · HPA: HDFC BANK LTD · OCR 97%
  - **Form 35 NOC:** Financier: HDFC BANK LTD · Chassis MZBEP812LNM779901 · Date 2026-03-30 · Status: VERIFIED_CLOSED
  - **Seller WhatsApp Note:** "HDFC NOC is signed and stamped for DL3CCV8192, please release escrow quickly."
- **Why Single-Document Checkers Failed:** Recycled Form 35 NOC from a different Kia Seltos: plate matches DL3CCV8192, but Form 35 chassis (MZBEP812LNM779901) contradicts Vahan & RC (MZBEP812LNM774210).
- **SIE Triggered Evidence:** Form 35 chassis MZBEP812LNM779901 != Vahan MZBEP812LNM774210

### Example 3: `HC-23` — Hidden Open Bank Loan / Missing Form 35 NOC (DL10CK4901 · Mahindra Scorpio-N Z8L AT)

- **Ground Truth:** `BLOCK` (hypothecation_form35_noc)
- **Tier 1 (Rules-Only):** `SAFE` — ❌ **MISSED (False Release)**
- **Tier 2 (Single-Model):** `SAFE` — ❌ **MISSED (False Release)**
- **Tier 3 (9-Model SIE):** `BLOCK` — ✅ **CAUGHT & ESCROW HELD**
- **Cross-Artifact Evidence Compared by SIE:**
  - **Vahan RTO Record:** Plate DL10CK4901 · Chassis MA1TA2YU2P6B33091 · Loan: OPEN (AXIS BANK LTD) · Ins: 2026-12-10 · PUC: 2026-09-05
  - **RC Scan:** Plate DL10CK4901 · Chassis MA1TA2YU2P6B33091 · HPA: AXIS BANK LTD · OCR 97%
  - **Form 35 NOC:** Financier: BAJAJ FINSERV LTD · Chassis MA1TA2YU2P6B33091 · Date 2026-03-29 · Status: VERIFIED_CLOSED
  - **Seller WhatsApp Note:** "Here is the stamped Form 35 NOC for my Scorpio-N. All 4 docs are green."
- **Why Single-Document Checkers Failed:** Financier mismatch across artifacts: Form 35 is issued by BAJAJ FINSERV LTD, while Vahan RTO holds an active lien under AXIS BANK LTD — RTO will reject hypothecation termination.
- **SIE Triggered Evidence:** Financier mismatch: Form 35 (BAJAJ FINSERV LTD) != Vahan (AXIS BANK LTD)

---

## 4. Verified Superlinked SIE Serverless Model Stack

- **Photo / Skewed Scan OCR:** `zai-org/GLM-OCR`
- **PDF / Structured Doc OCR:** `lightonai/LightOnOCR-2-1B`
- **Financier & Entity Reranker:** `Qwen/Qwen3-Reranker-4B`
- **Cross-Artifact Reasoning & JSON:** `Qwen/Qwen3.8-27B-FP8`
- **Zero-Shot Rule & Contradiction Gate:** `MoritzLaurer/deberta-v3-large-zeroshot-v2.0`
- **Named Entity & Span Extraction:** `numind/NuNER_Zero-span`
- **Outgoing Safety & Coercion Guardrail:** `Qwen/Qwen3Guard-Gen-4B`
