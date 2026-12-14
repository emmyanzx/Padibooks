# PadiBooks

> **Voice or WhatsApp chat in → verified Paystack money out, zero fake alerts.**

Built for **Zura Hack: Beta Edition** (Dec 7–20, 2026 · **Fintech & Payments** track).

---

## The Problem
Nigerian SMEs, market traders, and WhatsApp/Instagram vendors lose money every week in two painful ways:
1. **Uncollected credit sales:** Orders agreed by voice or WhatsApp (*"pay 150k now, balance 130k Friday"*) live in paper notebooks or memory—traders forget who owes what and keep extending credit to repeat late payers.
2. **Fake bank-transfer alerts:** Scammers show doctored app screenshots or spoofed SMS alerts during busy hours to walk away with goods before real funds settle.

## What PadiBooks Does
1. **Voice & WhatsApp Order Intake:** Record a voice note (**Nigerian Pidgin & English** primary; **Igbo, Yoruba & Hausa** Beta) or paste a messy WhatsApp customer order. Naira shorthand (`280k`, `1.5m`, `9.5k`) is normalized deterministically and validated with Zod.
2. **Visible 3-Stage Agent Pipeline + Human-in-the-Loop Guardrail:**
   - **Intake Parser Agent:** Extracts customer, items, total, paid now, balance due, and due date—and supports conversational corrections (*"No, it was 3 bags, not 4"*) before saving.
   - **Risk & Credit Guardrail Agent:** Computes a **Customer Trust Score (0–100)**, on-time rate, average days late, and total unpaid exposure from the ledger, flagging high-risk credit before it gets booked.
   - **Settlement & Chase Agent:** Generates a Paystack checkout link, a **5-language `wa.me` WhatsApp reminder** (`Pidgin · English · Igbo · Yoruba · Hausa`), and a live **QR verification receipt**.
3. **Zero-Fake-Alert Dispatch Gate (`/verify/[reference]`):** Every transfer order stays locked as **`Awaiting Verified Settlement`** until Paystack's **HMAC-SHA512 signed webhook** (`/api/webhooks/paystack`) settles it—automatically flipping the ledger and live `/verify/[reference]` QR page to **`CLEARED TO DISPATCH`**.

---

## Architecture

```mermaid
flowchart LR
  A[Voice Note / WhatsApp Paste] --> B[Intake Parser Agent\nGemini 3 Flash + Naira Normalizer]
  B --> C[Risk & Credit Guardrail Agent\nCustomer Trust Score + Exposure Check]
  C --> D{Human-in-the-Loop\nConfirm or Correct}
  D -->|Voice/Text Correction| B
  D -->|Confirm| E[Ledger + Paystack Link\n+ 5-Language wa.me Chase]
  E --> F[QR Receipt -> /verify/ref\nAwaiting Verified Settlement]
  G[Paystack Webhook\nHMAC-SHA512 Verified] -->|Valid Signature| H[Idempotent Settlement\nCLEARED TO DISPATCH]
  G -->|Forged / Unsigned| I[401 Blocked\nGoods Stay Locked]
```

---

## Quickstart

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3000** — PadiBooks comes pre-seeded with realistic Nigerian SME ledger history and 3 one-click demo scenarios so judges can test the full closed loop immediately (including **Test Fake Alert** → `401 Blocked` and **Simulate Signed Webhook** → `CLEARED TO DISPATCH`).

### Environment Variables (`.env.local`)
- `GEMINI_API_KEY` *(optional)* — Enables live Gemini 3 Flash (`gemini-3.1-flash-lite` / `gemini-3-flash-preview`) multimodal audio & text parsing (falls back cleanly to the built-in Naira/Pidgin parser when omitted).
- `PAYSTACK_SECRET_KEY` *(optional)* — Enables live Paystack Test checkout initialization & live HMAC-SHA512 webhook verification (uses the exact same constant-time HMAC-SHA512 verifier in clearly labeled Demo Mode when omitted).
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` *(optional, recommended on Vercel)* — Persists newly booked orders and webhook settlements across serverless instances (falls back cleanly to local `data/padibooks.json` when omitted).
- `NEXT_PUBLIC_APP_URL` — Base URL used for Paystack callbacks & `/verify/[reference]` QR links.

### Running Tests
```bash
npm test
```

---

## Credits (Zura Hack Rule 03)
- **Frameworks & Libraries:** Next.js 15, React 19, TypeScript, Tailwind CSS, Zod, Lucide React, `qrcode`, `@upstash/redis`, Vitest.
- **APIs & Services:** Google Gemini API (`gemini-3.1-flash-lite` / `gemini-3-flash-preview`), Paystack REST API & HMAC-SHA512 Webhooks, Upstash Redis (via Vercel Marketplace), WhatsApp `wa.me` click-to-chat deep links.
- **AI & Design Tools:** Built with AI-assisted coding and pair-programming tools during Zura Hack: Beta Edition (Dec 7–20, 2026), with UI and launch carousel polish guided by `@publikphigor`'s `unvibe` and `flyer-carousel` skills.
