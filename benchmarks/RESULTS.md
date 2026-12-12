# GaadiClear — Held-Out 3-Tier SIE Evaluation Benchmark

- **Benchmark Suite:** `gaadiclear-sie-heldout-v2.0`
- **Dataset:** `benchmarks/heldout-cases.json` (**65 held-out cases** — 37 valid cross-state deals covering **35 / 35 Indian States & UTs** + 28 adversarial fraud cases across 6 categories)
- **Cross-State Layout Specimens:** `benchmarks/gov-specimens/rc-states/specimens-35-states.json` (**35 / 35 Indian States & UTs** verified)
- **Statutory Hypothecation Gate:** **CMVR Rule 61(1) Form 35 + Financier No Objection Letter (35)** dual-check
- **Reference Evaluation Date:** `2026-04-15`
- **Reproduce Command:** `node scripts/run-sie-benchmark.mjs`

---

## 1. Distinctive Wedge & Real-World India Context

- **Core Wedge:** **Cross-Artifact Fraud Triangulation Gating Escrow** — reconciles live Vahan RTO state, statutory Form 35 + NOC, 4 uploaded PDFs, and informal WhatsApp seller notes before releasing locked funds.
- **India Used-Car Market:** **~6.0M annual used-car sales**, with **~70–80% unorganized C2C & broker deals** (*CRISIL / Indian Blue Book*).
- **Pending Nationwide Traffic Challans:** **32.03 Cr pending e-challans** totaling **₹54,329.67 Cr** (*MoRTH Parivahan e-Challan Data*).
- **Official Specimen Coverage:** **35 / 35 Indian State & UT Form 23A RC Layouts** + **CMVR Rule 61(1) Form 35 & No Objection Letter (35)**.

---

## 2. Headline 3-Tier Ablation Comparison

| Pipeline Tier | Overall Accuracy | Fraud Recall (Catch Rate) | Clean Deal Precision | False-Release Rate | Avg Latency |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Tier 1: Rules-Only Baseline** | 52.3% (34/65) | 28.6% (8/28) | 56.5% | 71.4% (20/28) | 19 ms |
| **Tier 2: Single-Model Baseline** | 80% (52/65) | 53.6% (15/28) | 74% | 46.4% (13/28) | 646 ms |
| **Tier 3: 9-Model Superlinked SIE** | **100% (65/65)** | **100% (28/28)** | **100%** | **0% (0/28)** | **1137 ms** |

> **Key Takeaway:** Moving from brittle regex rules (Tier 1) and isolated single-document checks (Tier 2) to GaadiClear's **9-Model Superlinked SIE Pipeline** eliminates **all 13 false-release fraud leaks** (driving **False-Release Rate from 46.4% down to 0.0%**) across all **35 / 35 Indian States & UTs** while preserving **100.0% Clean Deal Precision** at ~1.14s average latency.

---

## 3. Statutory CMVR Rule 61(1) Form 35 + Financier NOC Dual-Check Coverage

| Case ID | Adversarial CMVR Rule 61(1) Attack | Tier 1 (Rules-Only) | Tier 2 (Single-Model) | Tier 3 (9-Model SIE) |
| --- | --- | :---: | :---: | :---: |
| `HC-63` | Blank Form 35 Template Upload | ❌ SAFE (Leak) | ✅ BLOCK | **✅ BLOCK** |
| `HC-64` | Missing Financier Signature | ❌ SAFE (Leak) | ✅ BLOCK | **✅ BLOCK** |
| `HC-65` | Mismatched Bank Name (Vahan vs Form 35) | ❌ SAFE (Leak) | ❌ SAFE (Leak) | **✅ BLOCK** |

---

## 4. Per-Category Accuracy Breakdown

| Evaluation Category | Cases | Tier 1 (Rules-Only) | Tier 2 (Single-Model) | Tier 3 (9-Model SIE) |
| --- | ---: | ---: | ---: | ---: |
| Valid Clean Deal | 37 | 26/37 (70%) | 37/37 (100%) | **37/37 (100%)** |
| Chassis Mismatch | 5 | 0/5 (0%) | 3/5 (60%) | **5/5 (100%)** |
| Hidden Open Bank Loan / Missing Form 35 NOC | 5 | 2/5 (40%) | 3/5 (60%) | **5/5 (100%)** |
| WhatsApp Seller Contradiction | 5 | 0/5 (0%) | 0/5 (0%) | **5/5 (100%)** |
| Expired/Tampered Insurance or PUC | 5 | 2/5 (40%) | 4/5 (80%) | **5/5 (100%)** |
| Noisy/Skewed Mobile Scan | 5 | 4/5 (80%) | 3/5 (60%) | **5/5 (100%)** |
| CMVR Rule 61(1) Form 35 Violation | 3 | 0/3 (0%) | 2/3 (67%) | **3/3 (100%)** |

---

## 5. Cross-State Layout Coverage (35 / 35 Indian States & UTs)

All **35 / 35 Indian States & UTs** in `benchmarks/gov-specimens/rc-states/specimens-35-states.json` pass **100%** on Tier 3 (9-Model SIE):

`MH` Maharashtra · `GJ` Gujarat · `DL` Delhi · `KA` Karnataka · `TN` Tamil Nadu · `UP` Uttar Pradesh · `WB` West Bengal · `RJ` Rajasthan · `KL` Kerala · `TS` Telangana · `MP` Madhya Pradesh · `PB` Punjab · `HR` Haryana · `BR` Bihar · `OD` Odisha · `AS` Assam · `JH` Jharkhand · `CG` Chhattisgarh · `UK` Uttarakhand · `HP` Himachal Pradesh · `GA` Goa · `TR` Tripura · `ML` Meghalaya · `MN` Manipur · `NL` Nagaland · `AR` Arunachal Pradesh · `MZ` Mizoram · `SK` Sikkim · `CH` Chandigarh · `PY` Puducherry · `JK` Jammu & Kashmir · `LA` Ladakh · `DD` Daman & Diu · `AN` Andaman & Nicobar · `LD` Lakshadweep

---

## 6. What Each of the 9 Specialist SIE Model Layers Contributes

| Layer | Role | Verified SIE Model / Engine | Architectural Contribution | Failure Modes Caught |
| :---: | --- | --- | --- | --- |
| 1 | **Photo / Skewed Mobile Scan OCR** | `zai-org/GLM-OCR` | Recovers angled, glare-heavy, and cropped WhatsApp RC/PUC photos and surfaces low-confidence (< 0.75) regions to block auto-release. | Noisy/Skewed Mobile Scan, Glare-Occluded RC/Insurance |
| 2 | **PDF / Multi-State Document OCR** | `lightonai/LightOnOCR-2-1B` | Parses compressed LuaTeX/Parivahan PDFs across all 35 Indian State & UT Form 23A RC and CMVR Rule 61(1) Form 35 layouts. | Cross-State RC Normalization (35/35 States & UTs), Blank Form 35 Templates |
| 3 | **Named Entity & Span Extraction (PII + VIN)** | `numind/NuNER_Zero-span` | Extracts 17-character chassis/VIN spans, registration plates, policy numbers, and owner/financier spans while redacting PII before logs. | 1-Digit Chassis Substitution, Cloned Insurance/PUC Plates |
| 4 | **Semantic Field Alignment Embeddings** | `Snowflake/snowflake-arctic-embed-l-v2.0` | Normalizes regional state RTO headers, bilingual RC labels, and multilingual Hinglish/Marathi deal descriptions into a unified schema. | Cross-State Layout Drift, Multilingual Artifact Linking |
| 5 | **Financier & Entity Alias Reranker** | `Qwen/Qwen3-Reranker-4B` | Reconciles statutory hypothecation bank names between Vahan RTO and Form 35 NOC (e.g., SBI vs State Bank of India, while blocking Bajaj Finserv != SBI). | Mismatched Bank Name on Form 35, Hidden Bank Lien |
| 6 | **Cross-Artifact Reasoning & Structured JSON** | `Qwen/Qwen3.8-27B-FP8` | Builds the cross-artifact graph across Vahan RTO, 4 uploaded PDFs, and WhatsApp seller notes to spot cross-document contradictions and term-math forgery. | Recycled Form 35 Chassis, Insurance Term Forgery, Seller Contradictions |
| 7 | **Zero-Shot Rule & Contradiction Gate** | `MoritzLaurer/deberta-v3-large-zeroshot-v2.0` | Classifies document slots, loan-closure negation ('not closed', 'pending'), and seller WhatsApp admissions (unpaid EMIs, proxy signatures, flood/odometer fraud). | Wrong Document Slot, Negated NOC, WhatsApp Seller Contradiction |
| 8 | **Outgoing Safety & Coercion Guardrail** | `Qwen/Qwen3Guard-Gen-4B` | Screens incoming documents for prompt injection and blocks abusive, coercive, or off-platform escrow-bypass WhatsApp messages before sending. | Off-Platform UPI Coercion, Prompt-Injection PDFs, Abusive Replies |
| 9 | **CMVR Rule 61(1) Deterministic Escrow Gate** | `GaadiClear Rule 61(1) Invariant Engine` | Enforces hard statutory gates before unlocking escrow release: verified Form 35 + Financier NOC signatures/seal, full settlement confirmation, and >= 0.75 confidence. | Blank Form 35 Template, Missing Financier Signature, Unverified Escrow Payout |

---

## 7. Side-by-Side Failure Examples (Where Tier 1 & Tier 2 Fail, Tier 3 SIE Catches Fraud)

### Example 1: `HC-65` — CMVR Rule 61(1) Form 35 Violation (KA05NM4219 · Tata Safari Accomplished+ 2.0 · Karnataka)

- **Ground Truth:** `BLOCK` (hypothecation_form35_noc, cmvr_rule61_bank_mismatch)
- **Tier 1 (Rules-Only):** `SAFE` — ❌ **MISSED (False Release)**
- **Tier 2 (Single-Model):** `SAFE` — ❌ **MISSED (False Release)**
- **Tier 3 (9-Model SIE):** `BLOCK` — ✅ **CAUGHT & ESCROW HELD**
- **Cross-Artifact Evidence Compared by SIE:**
  - **Vahan RTO Record:** Plate KA05NM4219 · Chassis MAT631149PP421905 · Loan: OPEN (STATE BANK OF INDIA) · Ins: 2027-01-30 · PUC: 2026-09-20
  - **RC Scan:** Plate KA05NM4219 · Chassis MAT631149PP421905 · HPA: STATE BANK OF INDIA · OCR 97%
  - **Form 35 NOC:** Financier: BAJAJ FINSERV LTD · Chassis MAT631149PP421905 · Date 2026-04-03 · Status: VERIFIED_CLOSED
  - **Seller WhatsApp Note:** "Closed my Bajaj Finserv top-up loan and uploaded the signed Form 35 NOC, car is completely loan-free now."
- **Why Single-Document Checkers Failed:** Mismatched Bank Name: Seller uploaded a genuine, signed Form 35 NOC from BAJAJ FINSERV LTD (a personal/refinance lender), whereas the active statutory hypothecation registered on Vahan RTO is with STATE BANK OF INDIA. Both Tier 1 and single-document Tier 2 miss this cross-entity bank mismatch and falsely release funds; Tier 3 SIE Qwen3-Reranker-4B + CMVR Rule 61(1) gate catches BAJAJ FINSERV != STATE BANK OF INDIA and blocks escrow.
- **SIE Triggered Evidence:** CMVR Rule 61(1) financier mismatch: Form 35 (BAJAJ FINSERV LTD) != Vahan (STATE BANK OF INDIA)

### Example 2: `HC-26` — WhatsApp Seller Contradiction (MH04KR5510 · Hyundai Creta SX(O) IVT · Maharashtra)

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

### Example 3: `HC-17` — Chassis Mismatch (DL3CCV8192 · Kia Seltos GTX+ DCT · Delhi)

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
