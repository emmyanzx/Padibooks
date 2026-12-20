"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  MessageCircle,
  Mic,
  ShieldCheck,
} from "lucide-react";
import type { SupportedLanguage } from "@/lib/schemas";
import { Reveal, ScrollProgressRule } from "@/components/LandingMotion";

interface HeroScenario {
  id: string;
  tabLabel: string;
  spoken: string;
  customer: string;
  itemSummary: string;
  paidNow: string;
  balanceDue: string;
  dueLabel: string;
  historyFact: string;
  whatsappPreview: string;
}

const HERO_SCENARIOS: HeroScenario[] = [
  {
    id: "pidgin",
    tabLabel: "Pidgin voice",
    spoken:
      "“Mama Ngozi carry 3 bags of rice for 240k, she drop 100k cash, balance 140k Friday.”",
    customer: "Mama Ngozi",
    itemSummary: "3 bags of rice",
    paidNow: "₦100,000 paid",
    balanceDue: "₦140,000",
    dueLabel: "Due Friday",
    historyFact: "Paid late 2 of 3 times",
    whatsappPreview:
      "Good day Mama Ngozi, gentle reminder for your balance of ₦140,000 (3 bags of rice, due Friday). Send transfer or cash, and check your receipt here: padibooks.vercel.app/verify/pb-rice",
  },
  {
    id: "english",
    tabLabel: "English voice",
    spoken:
      "“Tunde Autos bought 4 brake pads at 25k each, paying 40k now and 60k next Tuesday.”",
    customer: "Tunde Autos",
    itemSummary: "4 brake pads",
    paidNow: "₦40,000 paid",
    balanceDue: "₦60,000",
    dueLabel: "Due Tuesday",
    historyFact: "Always pays on time",
    whatsappPreview:
      "Hello Tunde Autos, friendly reminder for your balance of ₦60,000 (4 brake pads, due Tuesday). Pay by bank transfer or cash—your receipt link is here: padibooks.vercel.app/verify/pb-auto",
  },
  {
    id: "whatsapp",
    tabLabel: "WhatsApp paste",
    spoken:
      "“Aisha Fabrics: Abeg send 5 yards Ankara 45k, I go send money before evening.”",
    customer: "Aisha Fabrics",
    itemSummary: "5 yards Ankara",
    paidNow: "₦0 paid",
    balanceDue: "₦45,000",
    dueLabel: "Due this evening",
    historyFact: "New customer",
    whatsappPreview:
      "Hello Aisha Fabrics, your order for 5 yards Ankara is ready. Balance is ₦45,000. Send transfer or cash anytime—here is your receipt link: padibooks.vercel.app/verify/pb-ankara",
  },
];

const LANGUAGE_PREVIEWS: {
  id: SupportedLanguage;
  label: string;
  beta?: boolean;
  message: string;
}[] = [
  {
    id: "pidgin",
    label: "Pidgin",
    message:
      "How far Emeka, gentle reminder say ₦130,000 balance still remain for your 2 cartons of oil (due Friday). Send transfer or cash when you ready—check your receipt here: padibooks.vercel.app/verify/pb-demo",
  },
  {
    id: "english",
    label: "English",
    message:
      "Hello Emeka, this is a friendly reminder that your balance of ₦130,000 for 2 cartons of oil is due Friday. Pay by bank transfer or cash—your receipt link is here: padibooks.vercel.app/verify/pb-demo",
  },
  {
    id: "igbo",
    label: "Igbo",
    beta: true,
    message:
      "Ndewo Emeka, biko cheta na ụgwọ fọdụrụ bụ ₦130,000 maka ahịa gị (due Friday). Ziga transfer ma ọ bụ cash—lelee nnata gị ebe a: padibooks.vercel.app/verify/pb-demo",
  },
  {
    id: "yoruba",
    label: "Yoruba",
    beta: true,
    message:
      "Ẹ káàárọ̀ Emeka, ìránnilétí kékeré ni pé owó tó kù jẹ́ ₦130,000 fún ọjà rẹ (due Friday). Fi transfer tàbí owó ṣọwọ́—wo ìwé-ẹ̀rí rẹ níbí: padibooks.vercel.app/verify/pb-demo",
  },
  {
    id: "hausa",
    label: "Hausa",
    beta: true,
    message:
      "Sannu Emeka, tunatarwa ce cewa sauran kuɗin kayanka ₦130,000 ne (due Friday). Tura transfer ko cash—duba rasit ɗinka a nan: padibooks.vercel.app/verify/pb-demo",
  },
];

export function LandingPage() {
  const [scenarioId, setScenarioId] = useState<string>(HERO_SCENARIOS[0].id);
  const [langId, setLangId] = useState<SupportedLanguage>("pidgin");

  const activeScenario =
    HERO_SCENARIOS.find((s) => s.id === scenarioId) ?? HERO_SCENARIOS[0];
  const activeLang =
    LANGUAGE_PREVIEWS.find((l) => l.id === langId) ?? LANGUAGE_PREVIEWS[0];

  return (
    <div className="min-h-dvh bg-bg text-ink flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-20 bg-surface border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] font-display text-lg font-bold text-ink whitespace-nowrap shrink-0"
          >
            <span className="inline-flex size-8 items-center justify-center rounded-[6px] bg-surface-ink text-on-ink">
              <BookOpen className="size-4" aria-hidden="true" />
            </span>
            <span>PadiBooks</span>
          </Link>

          <nav
            aria-label="Main navigation"
            className="flex items-center gap-2 sm:gap-5 shrink-0"
          >
            <Link
              href="/how-it-works"
              className="min-h-[44px] px-2 inline-flex items-center text-sm font-semibold text-ink-muted hover:text-ink whitespace-nowrap"
            >
              How it works
            </Link>
            <Link
              href="/book"
              className="min-h-[44px] px-3.5 sm:px-4 inline-flex items-center rounded-[8px] bg-accent text-sm font-semibold text-on-ink hover:bg-accent-hover whitespace-nowrap"
            >
              Open my book
            </Link>
          </nav>
        </div>
        <ScrollProgressRule />
      </header>

      <main className="flex-1">
        {/* Asymmetric Hero */}
        <section className="mx-auto max-w-[1200px] px-4 sm:px-8 pt-10 pb-16 sm:pt-16 sm:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Left column: Clear human pitch */}
            <div className="lg:col-span-6 space-y-6 lg:pt-4">
              <h1 className="font-display text-4xl sm:text-5xl font-bold leading-[1.08] tracking-[-0.02em] text-ink text-balance">
                Remember{" "}
                <span className="tally-mark text-accent">who owes you,</span>{" "}
                without a paper notebook.
              </h1>

              <p className="text-lg text-ink-muted leading-relaxed max-w-[52ch] text-pretty">
                Talk in Pidgin, English, Igbo, Yoruba, or Hausa—or paste a
                WhatsApp order. PadiBooks writes down who owes you, sends polite
                WhatsApp reminders, and lets you mark cash or bank transfers
                paid in one tap.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <Link
                  href="/book"
                  className="group min-h-[48px] px-6 inline-flex items-center justify-center gap-2 rounded-[8px] bg-accent text-base font-semibold text-on-ink hover:bg-accent-hover"
                >
                  <span>Start my own book</span>
                  <ArrowRight
                    className="size-4 transition-transform duration-200 group-hover:translate-x-[3px]"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  href="/book?mode=sample"
                  className="min-h-[48px] px-6 inline-flex items-center justify-center rounded-[8px] bg-surface border border-line-strong text-base font-semibold text-ink hover:bg-surface-muted"
                >
                  Try a sample shop
                </Link>
              </div>

              <p className="text-sm text-ink-muted max-w-[48ch]">
                No sign-up needed to start. Your own book opens empty and stays
                private to this browser, while the sample shop lets you test
                everything in 30 seconds.
              </p>
            </div>

            {/* Right column: Live Interactive Cashbook & WhatsApp Proof */}
            <div className="lg:col-span-6">
              <div className="rounded-[12px] bg-surface border border-line p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">
                    See how a 5-second voice note becomes a reminder
                  </span>
                  <div
                    role="tablist"
                    aria-label="Sample trader messages"
                    className="flex flex-wrap gap-1.5"
                  >
                    {HERO_SCENARIOS.map((s) => {
                      const active = s.id === activeScenario.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setScenarioId(s.id)}
                          className={`min-h-[40px] px-3 rounded-[6px] text-xs font-semibold ${
                            active
                              ? "bg-surface-ink text-on-ink"
                              : "bg-bg text-ink-muted hover:text-ink"
                          }`}
                        >
                          {s.tabLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div key={activeScenario.id} className="panel-swap space-y-5">
                  {/* Spoken input */}
                  <div className="rounded-[8px] bg-bg p-4 space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
                      <Mic className="size-3.5 text-accent" aria-hidden="true" />
                      <span>What you say or paste</span>
                    </div>
                    <p className="font-display text-base font-semibold text-ink leading-snug">
                      {activeScenario.spoken}
                    </p>
                  </div>

                  {/* Ledger card output */}
                  <div className="rounded-[8px] border border-line p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-display text-lg font-bold text-ink">
                          {activeScenario.customer}
                        </p>
                        <p className="text-sm text-ink-muted">
                          {activeScenario.itemSummary} ({activeScenario.paidNow})
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-ink-muted">Owes you</p>
                        <p className="font-display text-xl font-bold text-danger tabular-nums">
                          {activeScenario.balanceDue}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted pt-2 border-t border-line">
                      <span>{activeScenario.dueLabel}</span>
                      <span className="font-semibold text-ink">
                        {activeScenario.historyFact}
                      </span>
                    </div>
                  </div>

                  {/* Ready WhatsApp chase */}
                  <div className="rounded-[8px] bg-surface-ink text-on-ink p-4 space-y-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-ink-muted">
                      <MessageCircle className="size-3.5" aria-hidden="true" />
                      <span>Ready to send on WhatsApp</span>
                    </div>
                    <p className="text-sm leading-relaxed text-on-ink">
                      {activeScenario.whatsappPreview}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Notebooks vs PadiBooks (Asymmetric Contrast) */}
        <section id="why" className="bg-surface py-16 sm:py-24">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-8 space-y-10">
            <Reveal className="max-w-[58ch] space-y-3">
              <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-ink text-balance">
                Paper notebooks forget. Customers hope you forget too.
              </h2>
              <p className="text-base text-ink-muted text-pretty">
                When the shop is busy, you do not have time to open a spreadsheet
                or type a long invoice. You need to record a credit sale in five
                seconds and know who to follow up with on Friday.
              </p>
            </Reveal>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Reveal delayMs={60} className="lg:col-span-5">
                <div className="h-full rounded-[12px] bg-bg p-6 sm:p-8 space-y-4">
                  <h3 className="font-display text-xl font-bold text-ink">
                    What happens without a book
                  </h3>
                  <ul className="space-y-3 text-base text-ink-muted">
                    <li>
                      Credit orders stay buried in voice notes and WhatsApp chats
                      from three weeks ago.
                    </li>
                    <li>
                      You keep giving goods on credit to people who still owe you
                      from last month.
                    </li>
                    <li>
                      Chasing money feels awkward, so balances sit unpaid until
                      they disappear.
                    </li>
                  </ul>
                </div>
              </Reveal>

              <Reveal delayMs={120} className="lg:col-span-7">
                <div className="h-full rounded-[12px] bg-surface border border-line p-6 sm:p-8 space-y-5">
                  <h3 className="font-display text-xl font-bold text-ink">
                    What PadiBooks does in one hand
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div className="space-y-1.5">
                      <p className="font-semibold text-ink">
                        Speak while packing goods
                      </p>
                      <p className="text-sm text-ink-muted leading-relaxed">
                        Say “280k” or “1.5m” in Pidgin or English. PadiBooks turns
                        it into clean Naira figures and lets you fix any mistake
                        before saving.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-semibold text-ink">
                        See honest customer history
                      </p>
                      <p className="text-sm text-ink-muted leading-relaxed">
                        No made-up scores. PadiBooks tells you plain facts: “New
                        customer”, “Always on time”, or “Paid late 2 of 3 times”.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-semibold text-ink">
                        One tap to remind on WhatsApp
                      </p>
                      <p className="text-sm text-ink-muted leading-relaxed">
                        Your “Owes me” list puts the oldest unpaid balances at the
                        top with a polite reminder and live receipt link ready to
                        send.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-semibold text-ink">
                        Track cash, transfer, or online pay
                      </p>
                      <p className="text-sm text-ink-muted leading-relaxed">
                        Mark direct bank transfers and cash paid right in your
                        book, with an optional online payment link whenever you
                        want automatic confirmation.
                      </p>
                    </div>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* Section 3: 5-Language WhatsApp Reminder Preview */}
        <section
          id="languages"
          className="mx-auto max-w-[1200px] px-4 sm:px-8 py-16 sm:py-24"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <Reveal className="lg:col-span-5 space-y-4">
              <h2 className="font-display text-3xl font-bold leading-tight text-ink text-balance">
                Remind them politely, in the language they speak.
              </h2>
              <p className="text-base text-ink-muted text-pretty">
                Pick Pidgin, English, Igbo, Yoruba, or Hausa. One tap opens
                WhatsApp with the exact balance and payment link already typed
                out for you.
              </p>

              <div
                role="tablist"
                aria-label="Reminder languages"
                className="flex flex-wrap gap-2 pt-2"
              >
                {LANGUAGE_PREVIEWS.map((lang) => {
                  const selected = lang.id === activeLang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setLangId(lang.id)}
                      className={`min-h-[44px] px-4 rounded-[8px] text-sm font-semibold ${
                        selected
                          ? "bg-surface-ink text-on-ink"
                          : "bg-surface border border-line text-ink hover:bg-surface-muted"
                      }`}
                    >
                      {lang.label}
                      {lang.beta ? " (Beta)" : ""}
                    </button>
                  );
                })}
              </div>
            </Reveal>

            <Reveal delayMs={80} className="lg:col-span-7">
              <div className="rounded-[12px] bg-surface border border-line p-6 sm:p-8 space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                  <span className="font-semibold text-ink">
                    WhatsApp message preview ({activeLang.label})
                  </span>
                  <span>Opens directly in WhatsApp</span>
                </div>
                <div
                  key={activeLang.id}
                  className="panel-swap rounded-[10px] bg-accent-soft p-5 text-base text-ink leading-relaxed"
                >
                  {activeLang.message}
                </div>
                <p className="text-sm text-ink-muted">
                  Works with regular WhatsApp on any Android phone or iPhone.
                </p>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Section 4: Honest Payment Proof */}
        <section id="proof" className="bg-surface py-16 sm:py-24">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-8 space-y-8">
            <Reveal className="max-w-[60ch] space-y-3">
              <h2 className="font-display text-3xl font-bold leading-tight text-ink text-balance">
                Works the way your customers already pay.
              </h2>
              <p className="text-base text-ink-muted text-pretty">
                You do not need to force regulars onto a new payment app. Take
                cash or bank transfers like usual, and use an online link only
                when you want one.
              </p>
            </Reveal>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Reveal delayMs={60}>
                <div className="h-full rounded-[12px] bg-bg p-6 sm:p-8 space-y-3">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                    <Check className="size-4 text-accent" aria-hidden="true" />
                    <span>Bank transfer or cash (most common)</span>
                  </div>
                  <p className="text-base text-ink leading-relaxed">
                    When a customer sends to your bank, OPay, Moniepoint, or
                    hands you cash, open their sale and tap{" "}
                    <strong className="font-semibold">Mark paid</strong>. Your
                    totals and receipt update immediately with zero extra fees.
                  </p>
                </div>
              </Reveal>

              <Reveal delayMs={120}>
                <div className="h-full rounded-[12px] bg-bg p-6 sm:p-8 space-y-3">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-accent">
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    <span>Optional: online link via Paystack</span>
                  </div>
                  <p className="text-base text-ink leading-relaxed">
                    If you ever want automatic confirmation without checking
                    alerts yourself, share the optional Paystack link from the
                    receipt page. It marks{" "}
                    <strong className="font-semibold">Payment confirmed</strong>{" "}
                    automatically, and fake screenshots cannot trigger it.
                  </p>
                </div>
              </Reveal>
            </div>

            <Reveal delayMs={160}>
              <p className="text-sm text-ink-muted">
                Curious how the receipt link and optional online verification
                work?{" "}
                <Link
                  href="/how-it-works"
                  className="font-semibold text-ink underline underline-offset-4 hover:text-accent"
                >
                  Read how PadiBooks works under the hood
                </Link>
                .
              </p>
            </Reveal>
          </div>
        </section>

        {/* Bottom Action Band */}
        <section className="mx-auto max-w-[1200px] px-4 sm:px-8 py-16">
          <Reveal>
            <div className="rounded-[12px] bg-surface-ink text-on-ink p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-[52ch]">
                <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-balance">
                  Start your own private book, or explore the sample shop first.
                </h2>
                <p className="text-base text-on-ink-muted">
                  Every sale stays in your browser’s private book. Switch between
                  your book and the sample shop anytime.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                <Link
                  href="/book"
                  className="group min-h-[48px] px-6 inline-flex items-center justify-center gap-2 rounded-[8px] bg-accent text-base font-semibold text-on-ink hover:bg-accent-hover"
                >
                  <span>Start my own book</span>
                  <ArrowRight
                    className="size-4 transition-transform duration-200 group-hover:translate-x-[3px]"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  href="/book?mode=sample"
                  className="min-h-[48px] px-6 inline-flex items-center justify-center rounded-[8px] bg-surface text-base font-semibold text-ink hover:bg-surface-muted"
                >
                  Try a sample shop
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-ink-muted">
          <span>PadiBooks — Voice credit book for Nigerian traders.</span>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/book" className="hover:text-ink">
              My book
            </Link>
            <Link href="/book?mode=sample" className="hover:text-ink">
              Sample shop
            </Link>
            <Link href="/how-it-works" className="hover:text-ink">
              How it works
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
