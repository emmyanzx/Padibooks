# PadiBooks — Design Spec (Zura Hack: Beta Edition)

**Tagline:** *Voice or WhatsApp chat in → verified Paystack money out, zero fake alerts.*
**Track:** Fintech & Payments (Zura Hack: Beta Edition · Dec 7–20, 2026)
**Project Root:** `C:\Users\LEOX\.gemini\antigravity\scratch\padibooks`

---

## 1. Problem & Thesis
Millions of Nigerian SMEs, market traders, and WhatsApp/Instagram vendors run credit-based commerce (*"pay half now, balance Friday"*) in notebooks and memory while losing revenue to:
1. Uncollected/forgotten credit balances and repeat late payers.
2. Fake bank-transfer alert screenshots and spoofed SMS notifications when rushing orders out the door.

**PadiBooks** closes the entire loop in one cockpit:
1. **Multilingual Voice or WhatsApp Intake:** Record a voice note (primary: **English & Nigerian Pidgin**; clearly labeled **Beta**: **Igbo, Yoruba, Hausa**) or paste a messy WhatsApp chat order.
2. **Visible 3-Stage Agent Pipeline with Human-in-the-Loop Guardrails:**
   - **Intake Parser Agent:** Transcribes audio / parses text, normalizes Naira shorthand (`280k`, `1.5m`, `three fifty`), outputs strict Zod-validated fields, and supports conversational corrections (*"No, it was 3 bags, not 4"*) before saving.
   - **Risk & Credit Guardrail Agent:** Computes a deterministic **Customer Trust Score** (`0–100`) and late-payment history from the ledger, checks existing unpaid exposure, and explains *why* it flagged a credit sale on a confirmation card.
   - **Settlement & Chase Agent:** Generates a Paystack checkout link for the exact balance, a prefilled `wa.me` WhatsApp reminder selectable across **Pidgin · English · Igbo · Yoruba · Hausa**, and a tamper-proof **QR receipt**.
3. **Zero-Fake-Alert Verification (`/verify/[reference]`):** Every transaction stays `Awaiting Verified Settlement` until an **HMAC-SHA512 signed Paystack webhook** (`/api/webhooks/paystack`) settles it—automatically flipping the ledger and live QR verification page to **`Cleared to Dispatch`**.

---

## 2. Technical Architecture
- **Framework:** Next.js 15 (App Router, TypeScript), Tailwind CSS, Lucide React, `qrcode` (SVG/data URL QR generation), Zod, Vitest.
- **Pure Domain Core (`src/lib/`):**
  - `src/lib/schemas.ts` — Zod schemas for parsed intake, conversational corrections, confirmation payload, Paystack webhook events, and verification responses.
  - `src/lib/naira.ts` — Deterministic Naira shorthand normalizer (`280k` → `280000`, `1.5m` → `1500000`, `"₦45,000"`, spoken phrases) + formatter (`₦280,000`).
  - `src/lib/risk-engine.ts` — Deterministic Customer Trust Score (`0–100`), on-time percentage, avg days late, total unpaid exposure calculation, and structured risk reasoning.
  - `src/lib/ai/intake.ts` — Native Gemini multimodal audio/text parser & correction handler (`GEMINI_API_KEY`) with a rock-solid deterministic Pidgin/English fallback parser so local runs & tests work cleanly without external flakiness.
  - `src/lib/reminders.ts` — Multilingual payment reminder generator (`Pidgin`, `English`, `Igbo`, `Yoruba`, `Hausa`) + `wa.me` deep link builder.
  - `src/lib/paystack.ts` — Real Paystack Transaction Initialize API (`PAYSTACK_SECRET_KEY`), strict timing-safe HMAC-SHA512 webhook verifier (`verifyPaystackSignature`), and clearly labeled Demo Signed-Webhook helper using the exact same signature verification path.
  - `src/lib/store.ts` — Repository interface backed by Prisma/PostgreSQL when `DATABASE_URL` is configured, with a pre-seeded local JSON/memory store fallback for zero-friction local dev and instant demo seeding (Emeka Obi, Mama Chinedu, Tunde Autos, Aisha Fabrics).
- **API Routes (`src/app/api/`):**
  - `POST /api/intake/parse` — Accepts `multipart/form-data` (audio blob + language) or JSON (WhatsApp chat / transcript / sample ID), runs Intake + Risk Guardrail agents, returns structured draft + live trace steps.
  - `POST /api/intake/correct` — Applies conversational correction (*"No, 3 bags not 4"*) to an existing draft and re-runs Risk Guardrail.
  - `GET/POST /api/transactions` — Lists ledger + KPIs + customer trust directory; `POST` commits a human-confirmed draft, initializes Paystack checkout, and creates an `awaiting_settlement` or `partial` record with unique reference.
  - `POST /api/webhooks/paystack` — Verifies `x-paystack-signature` (HMAC-SHA512, timing-safe), enforces idempotency on `reference`, settles balance, updates Customer Trust metrics, and flips status to `cleared_to_dispatch`.
  - `POST /api/demo/simulate-webhook` — Clearly labeled judge/demo mode endpoint that signs a real `charge.success` payload with HMAC-SHA512 and dispatches it through the exact webhook verification pipeline.
- **Public Verification Page:**
  - `GET /verify/[reference]` — Server-rendered tamper-proof dispatch check displaying live settlement state (`CLEARED TO DISPATCH` vs. `UNVERIFIED — DO NOT RELEASE GOODS`), verified reference, amount settled, HMAC verification timestamp, and itemized order breakdown.

---

## 3. Global Constraints
- All project code written during Zura Hack (Dec 7–20, 2026); public repo; open-source libraries, public APIs, and AI tools credited in README/write-up.
- No fake "cleared" state: `cleared_to_dispatch` ONLY transitions after verified HMAC-SHA512 settlement or full verified cash/settlement confirmation.
- Built-in sample voice/WhatsApp scenarios MUST work in 1 click without requiring microphone permissions or paid API keys.
- Clean mobile + desktop responsive UI (`tabular-nums` for currency, warm alabaster `#FAF9F6` + deep emerald `#064E3B` + amber/red risk cues).
