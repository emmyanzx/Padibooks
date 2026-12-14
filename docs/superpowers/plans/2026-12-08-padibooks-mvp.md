# PadiBooks MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy `PadiBooks` — a Nigerian Pidgin/English voice & WhatsApp-to-ledger fintech cockpit with visible 3-stage agent guardrails, Customer Trust Scoring, Paystack HMAC-SHA512 webhook reconciliation, and tamper-proof `/verify/[reference]` QR dispatch receipts for Zura Hack: Beta Edition.

**Architecture:** Next.js App Router (TypeScript + Tailwind CSS) with pure, Vitest-tested domain modules under `src/lib/` (Naira normalizer, Zod schemas, deterministic Risk/Trust engine, Gemini + deterministic fallback parser, multilingual `wa.me` reminders, Paystack HMAC-SHA512 verifier, and dual-mode Prisma/JSON seeded repository) serving both the interactive cockpit (`/`) and the server-rendered QR verification route (`/verify/[reference]`).

**Tech Stack:** Next.js 15, React 19, TypeScript, Tailwind CSS, Zod, Lucide React, `qrcode`, Vitest, Gemini API (`@google/genai` or REST `fetch`), Paystack REST API + Node `crypto` HMAC-SHA512.

**Spec:** `docs/design.md`

## Global Constraints
- All code written fresh during Zura Hack (Dec 7–20, 2026).
- Primary intake languages: English & Nigerian Pidgin; Igbo, Yoruba, and Hausa clearly labeled `Beta` on intake and fully supported on `wa.me` payment reminders.
- `cleared_to_dispatch` status MUST only be triggered by verified settlement (Paystack HMAC-SHA512 webhook or verified full payment) — never by unverified screenshots or unsigned requests.
- Built-in 1-click sample scenarios (Pidgin credit sale, messy WhatsApp order, Igbo/English mixed order) MUST work cleanly even without mic access or API keys.
- All currency values formatted in `₦` with `tabular-nums`; UI designed to win **Best Design** alongside Overall.

## Review Focus
- **Naira shorthand ambiguity:** Inputs like `"280k"`, `"1.5m"`, `"₦45,000"`, `"pay 150k balance 130k"`, or `"zero paid"` must parse deterministically without dropping zeros or turning `280k` into `280`.
- **Conversational correction arithmetic:** Correcting quantity or unit price (e.g., `"No, it was 3 bags, not 4"`) must recalculate total and remaining balance accurately and never produce negative balances.
- **Webhook tampering & replay attacks:** `POST /api/webhooks/paystack` must reject missing/invalid `x-paystack-signature` with `401`, and must handle duplicate `charge.success` deliveries for the same `reference` idempotently (returning `200` without double-crediting the ledger).
- **Unknown or unpaid QR references:** `/verify/INVALID-REF` must render an explicit unverified warning rather than crashing (`500`), and unpaid orders must display `UNVERIFIED — DO NOT RELEASE GOODS`.
- **Missing env vars in demo/judge environments:** Absence of `GEMINI_API_KEY`, `PAYSTACK_SECRET_KEY`, or `DATABASE_URL` must gracefully run in clearly labeled Demo Mode with real HMAC-SHA512 verification rather than throwing unhandled exceptions.

---

### Task 1: Project Scaffold, Config & Core Schemas / Naira Normalizer
**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.env.example`, `.gitignore`
- Create: `src/lib/naira.ts`
- Create: `src/lib/schemas.ts`
- Test: `tests/naira-and-schemas.test.ts`

**Interfaces:**
- Produces: `parseNairaAmount(input: string | number): number | null`, `formatNaira(amount: number): string`, `ParsedIntakeSchema`, `CorrectionRequestSchema`, `CommitTransactionSchema`, `SupportedLanguage`

- [ ] **Step 1:** Initialize Next.js + TypeScript + Tailwind + Vitest project files in `C:\Users\LEOX\.gemini\antigravity\scratch\padibooks` and run `npm install`.
- [ ] **Step 2:** Write failing unit tests in `tests/naira-and-schemas.test.ts` covering `280k`, `1.5m`, `₦45,000`, negative/invalid inputs, and Zod validation bounds.
- [ ] **Step 3:** Implement `src/lib/naira.ts` and `src/lib/schemas.ts`.
- [ ] **Step 4:** Run `npx vitest run tests/naira-and-schemas.test.ts` — verify PASS.

---

### Task 2: Customer Trust & Credit Risk Guardrail Engine + Seed Data
**Files:**
- Create: `src/lib/risk-engine.ts`
- Create: `src/lib/seed-data.ts`
- Create: `src/lib/store.ts`
- Test: `tests/risk-engine.test.ts`

**Interfaces:**
- Consumes: `ParsedIntake` from `src/lib/schemas.ts`
- Produces: `evaluateCreditRisk(customerName: string, proposedBalance: number, history: TransactionRecord[]): RiskAssessment`, `computeCustomerProfile(name: string, history: TransactionRecord[]): CustomerTrustProfile`, `getStore()` (`listTransactions`, `getTransactionByRef`, `createTransaction`, `settleTransactionByRef`, `listCustomerProfiles`)

- [ ] **Step 1:** Write failing tests in `tests/risk-engine.test.ts` covering repeat late payer (Emeka with existing ₦40,000 debt + ₦130,000 new balance → flagged high/medium risk with exact exposure `₦170,000`), reliable customer (Mama Chinedu → low risk), brand-new customer on credit (moderate caution), and full cash/prepaid sale (no credit risk).
- [ ] **Step 2:** Implement `src/lib/risk-engine.ts`, `src/lib/seed-data.ts` (realistic Nigerian SME dataset), and `src/lib/store.ts` (atomic file-backed JSON store with instant reset & clean async interface ready for Postgres).
- [ ] **Step 3:** Run `npx vitest run tests/risk-engine.test.ts` — verify PASS.

---

### Task 3: Multilingual Voice/WhatsApp Intake Parser, Conversational Correction & `wa.me` Reminders
**Files:**
- Create: `src/lib/ai/intake.ts`
- Create: `src/lib/reminders.ts`
- Create: `src/lib/samples.ts`
- Test: `tests/intake-and-reminders.test.ts`

**Interfaces:**
- Consumes: `parseNairaAmount`, `ParsedIntakeSchema`, `evaluateCreditRisk`
- Produces: `parseIntake({ text?, audioBase64?, audioMimeType?, language, source }): Promise<IntakePipelineResult>`, `applyCorrection(draft: ParsedIntake, instruction: string): Promise<IntakePipelineResult>`, `buildReminder(tx: TransactionRecord, language: ReminderLanguage): { message: string; whatsappUrl: string }`, `DEMO_SAMPLES`

- [ ] **Step 1:** Write failing tests in `tests/intake-and-reminders.test.ts` covering Pidgin credit sale (`"Abeg record say Emeka collect 4 bags of rice for 280k, he pay 150k transfer, balance 130k due Friday"`), messy WhatsApp hoodie order, conversational correction (`"No, it was 3 bags, not 4"` recalculating total & balance without going negative), and `wa.me` links across all 5 languages (`pidgin`, `english`, `igbo`, `yoruba`, `hausa`).
- [ ] **Step 2:** Implement `src/lib/ai/intake.ts` (Gemini 2.5 Flash multimodal API when `GEMINI_API_KEY` is set + deterministic Pidgin/English rule engine fallback), `src/lib/reminders.ts`, and `src/lib/samples.ts`.
- [ ] **Step 3:** Run `npx vitest run tests/intake-and-reminders.test.ts` — verify PASS.

---

### Task 4: Paystack Checkout, HMAC-SHA512 Webhook Security & Idempotent Settlement APIs
**Files:**
- Create: `src/lib/paystack.ts`
- Create: `src/app/api/intake/parse/route.ts`
- Create: `src/app/api/intake/correct/route.ts`
- Create: `src/app/api/transactions/route.ts`
- Create: `src/app/api/webhooks/paystack/route.ts`
- Create: `src/app/api/demo/simulate-webhook/route.ts`
- Test: `tests/paystack-webhook.test.ts`

**Interfaces:**
- Consumes: `getStore`, `parseIntake`, `applyCorrection`, `buildReminder`
- Produces: `signPaystackPayload(rawBody: string, secret: string): string`, `verifyPaystackSignature(rawBody: string, signature: string | null, secret: string): boolean`, `initializePaystackCheckout(...)`, REST endpoints

- [ ] **Step 1:** Write failing tests in `tests/paystack-webhook.test.ts` covering valid HMAC-SHA512 verification, tampered signature rejection (`401`), missing signature rejection (`401`), idempotent duplicate `charge.success` delivery (second call returns `200` with `alreadySettled: true` and does not double-credit), and partial-to-cleared transition.
- [ ] **Step 2:** Implement `src/lib/paystack.ts` and all API route handlers.
- [ ] **Step 3:** Run `npx vitest run tests/paystack-webhook.test.ts` — verify PASS.

---

### Task 5: High-Craft Fintech Cockpit UI (`/`) & Tamper-Proof QR Verification Page (`/verify/[reference]`)
**Files:**
- Create: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`
- Create: `src/app/verify/[reference]/page.tsx`
- Create: `src/components/PadiBooksCockpit.tsx`
- Create: `src/components/VoiceRecorderCard.tsx`
- Create: `src/components/AgentTracePanel.tsx`
- Create: `src/components/ConfirmationCard.tsx`
- Create: `src/components/LedgerPanel.tsx`
- Create: `src/components/QrReceiptModal.tsx`

- [ ] **Step 1:** Build the editorial Nigerian fintech theme (warm alabaster `#FAF9F6`, deep emerald `#064E3B`, crisp hairline borders, `Plus Jakarta Sans` + `JetBrains Mono` with `tabular-nums`).
- [ ] **Step 2:** Build Voice Recorder (`MediaRecorder` + live audio level meter + 1-click realistic demo samples + WhatsApp paste tab + `English / Pidgin` primary & `Igbo / Yoruba / Hausa (Beta)` selector).
- [ ] **Step 3:** Build Visible 3-Stage Agent Trace Panel + Human-in-the-Loop Confirmation Card with inline editing AND conversational correction (*"No, it was 3 bags, not 4"*).
- [ ] **Step 4:** Build Live Ledger, Customer Trust Directory, 5-language `wa.me` Reminder Drawer, QR Receipt Modal, and Demo Signed-Webhook trigger.
- [ ] **Step 5:** Build server-rendered `/verify/[reference]` page showing live settlement verification (`CLEARED TO DISPATCH` vs `UNVERIFIED — DO NOT RELEASE GOODS`).

---

### Task 6: Full Verification, Production Build, README & Local Live Preview
**Files:**
- Create: `README.md` (with architecture diagram, quickstart, env vars, and Rule 03 open-source/API/AI credits for Zura Hack)

- [ ] **Step 1:** Run full test suite (`npx vitest run`) — confirm 100% pass.
- [ ] **Step 2:** Run `npm run build` — confirm zero TypeScript or Next.js build errors.
- [ ] **Step 3:** Start local dev server (`npm run dev`), open in browser / verify end-to-end flow (Voice/Sample → Agent Trace → Correction → Confirm → Paystack Link + `wa.me` Reminder → QR `/verify/[ref]` Unverified → Signed Webhook → `/verify/[ref]` **CLEARED TO DISPATCH**).
