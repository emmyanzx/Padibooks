import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";

export const metadata = {
  title: "How PadiBooks works",
  description:
    "Plain and technical guide to how PadiBooks turns voice notes into a private credit book, WhatsApp reminders, and verified Paystack receipts.",
};

export default function HowItWorksPage() {
  return (
    <div className="min-h-dvh bg-bg text-ink flex flex-col">
      <header className="sticky top-0 z-20 bg-surface border-b border-line">
        <div className="mx-auto max-w-[860px] px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] font-display text-lg font-bold text-ink"
          >
            <span className="inline-flex size-8 items-center justify-center rounded-[6px] bg-surface-ink text-on-ink">
              <BookOpen className="size-4" aria-hidden="true" />
            </span>
            <span>PadiBooks</span>
          </Link>
          <Link
            href="/"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back home</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[860px] px-4 sm:px-6 py-10 space-y-8">
        <section className="space-y-3 max-w-[62ch]">
          <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-ink text-balance">
            How PadiBooks works
          </h1>
          <p className="text-base text-ink-muted leading-relaxed">
            In plain terms for traders, and with the exact engineering details
            for reviewers and judges.
          </p>
        </section>

        <section className="rounded-[12px] bg-surface border border-line p-6 sm:p-8 space-y-6">
          <h2 className="font-display text-2xl font-bold text-ink">
            The four steps in everyday terms
          </h2>
          <ol className="space-y-4 text-base text-ink-muted list-decimal pl-5">
            <li>
              <strong className="font-semibold text-ink">
                Speak or paste the order:
              </strong>{" "}
              Say what the customer took and how much they owe in Pidgin,
              English, Igbo, Yoruba, or Hausa. Naira shorthand like “280k” or
              “1.5m” is turned into exact numbers automatically.
            </li>
            <li>
              <strong className="font-semibold text-ink">
                Check and fix before saving:
              </strong>{" "}
              You see the customer’s name, balance, and past payment record
              before anything enters your book. You can edit any box or type a
              quick correction like “No, 3 bags not 4”.
            </li>
            <li>
              <strong className="font-semibold text-ink">
                Remind them on WhatsApp:
              </strong>{" "}
              Your book puts the oldest unpaid balances at the top. One tap
              opens WhatsApp with a polite message in their language and a live
              receipt link.
            </li>
            <li>
              <strong className="font-semibold text-ink">
                Record payments however they pay:
              </strong>{" "}
              Most customers pay by bank transfer or cash—just tap “Mark paid”
              to update your balance immediately. An optional Paystack link is
              also available on the receipt if you want automatic confirmation.
            </li>
          </ol>
        </section>

        <section className="rounded-[12px] bg-surface border border-line p-6 sm:p-8 space-y-5">
          <h2 className="font-display text-2xl font-bold text-ink">
            Under the hood (for judges and developers)
          </h2>
          <div className="space-y-4 text-sm text-ink-muted leading-relaxed">
            <p>
              <strong className="font-semibold text-ink">
                Voice &amp; WhatsApp parser:
              </strong>{" "}
              <code className="rounded-[4px] bg-bg px-1.5 py-0.5 text-ink">
                POST /api/intake/parse
              </code>{" "}
              sends audio or text to Gemini 3 Flash with a deterministic Naira
              shorthand normalizer and strict Zod schema validation, plus a
              local fallback parser so it never breaks offline.
            </p>
            <p>
              <strong className="font-semibold text-ink">
                Private per-browser books:
              </strong>{" "}
              Middleware assigns each browser an HttpOnly cookie (
              <code className="rounded-[4px] bg-bg px-1.5 py-0.5 text-ink">
                pb_book_id
              </code>
              ). Personal books store under{" "}
              <code className="rounded-[4px] bg-bg px-1.5 py-0.5 text-ink">
                padibooks:v2:book:&lt;id&gt;
              </code>{" "}
              (starting empty) and Sample shops store under{" "}
              <code className="rounded-[4px] bg-bg px-1.5 py-0.5 text-ink">
                padibooks:v2:sample:&lt;id&gt;
              </code>{" "}
              in Upstash Redis, with a reference index for public{" "}
              <code className="rounded-[4px] bg-bg px-1.5 py-0.5 text-ink">
                /verify/[reference]
              </code>{" "}
              receipts.
            </p>
            <p>
              <strong className="font-semibold text-ink">
                Paystack webhook verification:
              </strong>{" "}
              <code className="rounded-[4px] bg-bg px-1.5 py-0.5 text-ink">
                POST /api/webhooks/paystack
              </code>{" "}
              verifies{" "}
              <code className="rounded-[4px] bg-bg px-1.5 py-0.5 text-ink">
                x-paystack-signature
              </code>{" "}
              using constant-time HMAC-SHA512 (
              <code className="rounded-[4px] bg-bg px-1.5 py-0.5 text-ink">
                crypto.timingSafeEqual
              </code>
              ), rejects forged payloads with HTTP 401, and enforces idempotent
              settlement so replays never double-credit a balance.
            </p>
          </div>

          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              href="/book?mode=sample"
              className="min-h-[48px] px-5 rounded-[8px] bg-accent text-sm font-semibold text-on-ink hover:bg-accent-hover inline-flex items-center gap-2"
            >
              <span>Test it in the Sample shop</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/book"
              className="min-h-[48px] px-5 rounded-[8px] bg-bg border border-line-strong text-sm font-semibold text-ink hover:bg-surface-muted inline-flex items-center"
            >
              Open my own empty book
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
