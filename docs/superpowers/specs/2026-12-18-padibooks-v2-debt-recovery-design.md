# PadiBooks v2 — Debt-Recovery & First-Time UX Redesign Spec

**Date:** 2026-12-18  
**Target:** Zura Hack: Beta Edition (deadline Dec 20, 2026)  
**Project Root:** `C:\Users\LEOX\.gemini\antigravity\scratch\padibooks`

---

## 1. Intent & Why

PadiBooks v1 was built like a developer hackathon cockpit: landing straight on fake seeded data (`Nigeria Merchant #8842`), exposing developer jargon (`HMAC-SHA512`, `signed webhook`, `HTTP 401`, `Pipeline execution log`), sharing a single global Redis ledger across all visitors, and over-claiming that it catches *every* bank-transfer fake alert when Paystack can only verify payments made through a Paystack link.

**PadiBooks v2** refocuses the product on the sharp, honest problem Nigerian SMEs and WhatsApp/market traders face every day:
> **"Say who owes you, in Pidgin or your language. PadiBooks keeps your book and chases them on WhatsApp with a Paystack pay link."**

- **One-line quality definition (Unvibe):** *Reads like a crisp Nigerian merchant cashbook and receipt stamp, and works one-handed on a 390px phone.*
- **What stays:** Gemini 3 Flash voice/text intake (`src/lib/ai/intake.ts`), deterministic Naira normalizer (`src/lib/naira.ts`), 5-language WhatsApp `wa.me` reminders (`src/lib/reminders.ts`), Paystack checkout & timing-safe HMAC-SHA512 webhook verification (`src/lib/paystack.ts`), and the cool WCAG-AA palette (`#F2F5F8` ground, `#0F1E2E` ink, `#0B5D47` forest green) with `Bitter` + `IBM Plex Sans`.
- **What changes:** Creative landing page at `/`, phone-first private workspace at `/book`, per-browser isolated storage, plain trader copy everywhere, honest Paystack confirmation framing, factual customer history instead of empty 0–100 trust scores, and a dedicated `/how-it-works` page for judges.

---

## 2. Approaches Considered

1. **Debt-Recovery First + Creative Landing Page + Private Per-Browser Books *(Selected)***
   - Refocuses `/` on explaining the problem and letting visitors pick **Start my own book** (empty, private) or **Try a sample shop** (clearly labeled demo).
   - Moves developer/judge proof (`HMAC-SHA512`, `401`, pipeline architecture) to `/how-it-works`.
   - Keeps Paystack verification honest: send a Paystack pay link inside the WhatsApp reminder; when paid, it clears automatically with a **Payment confirmed** stamp. Cash/direct bank transfers can also be marked paid manually.
   - **Trade-off:** Does not auto-verify direct OPay/Moniepoint bank transfers without a Paystack link (deferred to v3 with Dedicated Virtual Accounts once Paystack DVA approval is verified).
2. **Fake-Alert Gate First via Paystack Dedicated Virtual Accounts *(Deferred)***
   - Would catch normal bank transfers automatically, but requires Paystack DVA provisioning/approval that risks blocking the Dec 20 Zura submission.
3. **Polish v1 UI Without Changing the Pitch *(Rejected)***
   - Leaves the core honesty gap intact for fintech judges and keeps a desktop-heavy layout.

---

## 3. Information Architecture & Routes

| Route | Audience | Job |
| :--- | :--- | :--- |
| `/` | First-time visitors, traders, judges | Creative brand landing page: explains PadiBooks in 5 seconds, includes a live interactive Pidgin-to-WhatsApp preview, shows the 5-language reminder switcher, and routes to **Start my own book** (`/book`) or **Try a sample shop** (`/book?mode=sample`). |
| `/book` | Traders (`My book`) & judges (`?mode=sample`) | Phone-first single-column workspace with 3 tabs (**Home**, **Owes me**, **Customers**). Big hold-to-talk mic / WhatsApp paste intake, sorted "Who owes you" list, 1-tap WhatsApp reminders, manual **Mark paid**, and Paystack pay links. Demo test buttons exist **only** in `?mode=sample`. |
| `/verify/[reference]` | Buyers & traders | Clean mobile receipt page showing **Payment confirmed** (with Paystack confirmation badge) or **Not paid yet — balance ₦X** with a direct **Pay now with Paystack** button. |
| `/how-it-works` | Zura Hack judges & developers | Technical explainer covering the 3-stage voice/risk/chase pipeline, timing-safe HMAC-SHA512 webhook verification (`401` on forged payloads), idempotent settlement, and per-book Redis storage, with a link into Sample Shop to test live. |

---

## 4. Visual & Copy Standards (Unvibe)

- **Typography:** Keep `Bitter` (display — evokes printed cashbooks and receipt stamps) and `IBM Plex Sans` (UI sans — crisp `tabular-nums` for Naira amounts). Self-hosted via `next/font/google` with `display: swap`.
- **Palette:** Cool neutral ground `#F2F5F8`, white surface `#FFFFFF`, deep ink `#0F1E2E`, muted slate `#425669` (>= 7:1 contrast), restrained forest green accent `#0B5D47` (primary CTA & `.tally-mark` double-ruled cashbook tally only), danger `#A4192E`, info `#1B4B8A`. Zero gradients, zero eyebrows, zero middot pills, zero thick left borders, zero decorative `01/02/03` numbers, zero hype copy.
- **Plain Trader Vocabulary in `/book`:**
  - `Owes you` · `Part-paid` · `Payment confirmed` · `Paid (recorded by you)`
  - `Remind on WhatsApp` · `Copy pay link` · `Mark paid` · `Share receipt`
  - **Customer facts (no empty 0–100 score):** `New customer` · `Always on time` · `Paid late 2 of 3 times` · `Owes ₦25,000 · 12 days`
- **Motion:** 150–300ms eased state transitions (`opacity` / `transform`, `<= 16px`), fully disabled under `prefers-reduced-motion: reduce`.

---

## 5. Data Isolation & Backend Changes

1. **Per-Browser Private Book (`src/lib/book-session.ts`):**
   - HttpOnly cookie `pb_book_id` (UUID v4, `SameSite=Lax`, 180-day max-age).
   - `My book` reads/writes Redis key `padibooks:book:<bookId>` (starts **empty** on first visit; never seeded with fake merchants).
   - `Sample shop` (`?mode=sample`) reads/writes `padibooks:sample:<bookId>` (pre-seeded per visitor so visitors never overwrite each other's demo!).
   - Reference index `padibooks:ref:<reference> -> storageKey` ensures `/verify/[reference]` and `/api/webhooks/paystack` resolve the exact book cleanly without exposing any other user's data.
   - Backwards-compatible default store preserved so existing Vitest suites continue passing.
2. **Manual Payment Recording (`POST /api/transactions/[reference]/pay`):**
   - Lets a trader in `My book` mark cash or direct bank-transfer payments received (`amountNaira`, `method: "cash" | "bank_transfer"`), updating balance due and tagging payment proof honestly as `merchant_recorded` vs `paystack_verified`.
3. **Sample-Only Simulation Gate:**
   - `/api/demo/simulate-webhook` operates strictly on `sample` mode (or test env) so production books never expose demo confirmation buttons.

---

## 6. Goals, Non-Goals & Success Criteria

- **Goals:**
  - A first-time visitor understands PadiBooks in 5 seconds on `/` and can try it interactively before opening `/book`.
  - Zero developer jargon on `/` and `/book`; zero horizontal scroll at `390px`; all tap targets `>= 44×44px`.
  - Complete privacy isolation between visitors' books.
  - All existing + new Vitest tests pass, clean `next build`, deployed live to Vercel, verified on desktop + mobile.
- **Non-Goals (Deferred Post-Zura):**
  - Phone/OTP authentication (SMS cost & scope).
  - Paystack Dedicated Virtual Accounts for automatic direct bank-transfer detection.
  - Automated scheduled WhatsApp Business API bots (we stay on zero-cost `wa.me` 1-tap links).
