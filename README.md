# PadiBooks

> **Say who owes you, in Pidgin or your language. PadiBooks keeps your private book and chases them on WhatsApp with a Paystack pay link.**

Built for **Zura Hack: Beta Edition** (Dec 7–20, 2026 · **Fintech & Payments** track).

---

## The Problem
Nigerian SMEs, market traders, and WhatsApp/Instagram sellers lose money every week because credit sales (*"pay half now, balance Friday"*) live in paper notebooks or memory. Balances get forgotten, repeat late payers keep getting credit, and chasing money feels awkward.

## What PadiBooks Does
1. **Voice & WhatsApp Credit Intake:** Speak a sale in **Pidgin** or **English** (plus **Igbo, Yoruba, and Hausa** Beta) or paste a WhatsApp order. Naira shorthand (`280k`, `1.5m`, `9.5k`) turns into exact figures with a review card before anything enters your book.
2. **Private Per-Browser Book + Sample Shop:** Every visitor gets their own empty, private book (`/book`) isolated by an HttpOnly session cookie, or can explore a clearly labeled **Sample shop** (`/book?mode=sample`) with practice data.
3. **1-Tap WhatsApp Reminders in 5 Languages:** Your **Owes me** list sorts unpaid balances by oldest debt first. Pick Pidgin, English, Igbo, Yoruba, or Hausa and tap **Remind on WhatsApp** to send a polite message with a Paystack pay link.
4. **Honest Payment Confirmation:**
   - **Paid through your Paystack link:** Paystack notifies `/api/webhooks/paystack` with an HMAC-SHA512 signature (`crypto.timingSafeEqual`), clears the balance automatically, and stamps the public receipt (`/verify/[reference]`) **Payment confirmed**. Forged alerts return `401` and leave the balance unpaid.
   - **Paid in cash or direct bank transfer:** Tap **Mark paid** in your book to record cash or direct transfers manually.

---

## Quickstart

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3000** for the landing page, **http://localhost:3000/book** for your private empty book, **http://localhost:3000/book?mode=sample** for the pre-seeded Sample shop, or **http://localhost:3000/how-it-works** for the technical breakdown.

### Running Tests
```bash
npm test
```

---

## Credits (Zura Hack Rule 03)
- **Frameworks & Libraries:** Next.js 15, React 19, TypeScript, Tailwind CSS, Zod, Lucide React, `@upstash/redis`, Vitest.
- **APIs & Services:** Google Gemini API (`gemini-3-flash-preview` / `gemini-3.1-flash-lite` with local fallback parser), Paystack REST API & HMAC-SHA512 Webhooks, Upstash Redis, WhatsApp `wa.me` links.
- **AI & Design Tools:** Built with AI-assisted coding and design tools during Zura Hack: Beta Edition (Dec 7–20, 2026), guided by the `unvibe` visual system.
