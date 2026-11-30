# GaadiClear — Peer-to-Peer Used Vehicle RC, Challan & Escrow Agent

* **Workflow:** Peer-to-peer used vehicle buyers and sellers in India currently verify RC smart cards, active bank hypothecation, pending traffic e-challans, and handwritten *bech-nama* (delivery notes) manually across WhatsApp chats, risking hidden fines, unclosed loans, and post-sale legal liability.
* **Input:** Photos of the RC smart card, handwritten *bech-nama* receipt, and UPI token screenshots; PDFs of the Parivahan e-challan report, insurance policy, and Bank Form 35 NOC; and buyer/seller WhatsApp voice notes and texts in Marathi, Hindi, and English.
* **Action:** Extracts typed vehicle and payment records via SIE specialist models, cross-matches chassis/engine numbers and messy references against RTO rules with confidence scores, holds escrow payout if hypothecation or challans fail compliance checks, masks PII, and sends guardrail-checked bilingual updates for human approval.
* **Proof:** Structured reconciliation JSON with per-field confidence scores, deterministic rule-audit logs, blocked unsafe/premature payout states, and verified bilingual messages across 5 real-world test cases.

---

## Closest Existing Product & What GaadiClear Solves That It Doesn't

* **Closest Existing Products:** **Cars24 / Spinny** (India) and **Carvana / AutoTrader** (Global).
* **The Gap:** Existing platforms operate as full-stack dealerships that inspect inventory through standardized web forms and charge 8–15% dealer margins. Zero consumer agents audit direct peer-to-peer Indian RTO documents, handwritten *bech-nama* slips, and Marathi/Hindi WhatsApp voice negotiations to gate an escrow payout.

---

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and add your `SIE_API_KEY` from [console.superlinked.com](https://console.superlinked.com):
   ```bash
   cp .env.example .env.local
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
