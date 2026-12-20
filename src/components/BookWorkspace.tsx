"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronRight,
  Home,
  ListChecks,
  MessageCircle,
  Search,
  Users,
} from "lucide-react";
import { BookIntakeCard } from "@/components/BookIntakeCard";
import { BookSaleDrawer } from "@/components/BookSaleDrawer";
import type { BookMode } from "@/lib/book-session";
import { formatNaira } from "@/lib/naira";
import {
  daysSinceIso,
  describeCustomerFact,
  describeSaleStatus,
} from "@/lib/plain-labels";
import { buildPaymentReminder } from "@/lib/reminders";
import type {
  CustomerTrustProfile,
  IntakeSource,
  ParsedIntake,
  RiskAssessment,
  SupportedLanguage,
  TransactionRecord,
} from "@/lib/schemas";
import type { LedgerMetrics } from "@/lib/store";

type TabId = "home" | "owes" | "customers";
type FilterId = "all" | "unpaid" | "partial" | "paid";

interface BookWorkspaceProps {
  mode: BookMode;
  initialTransactions: TransactionRecord[];
  initialCustomers: CustomerTrustProfile[];
  initialMetrics: LedgerMetrics;
}

export function BookWorkspace({
  mode,
  initialTransactions,
  initialCustomers,
  initialMetrics,
}: BookWorkspaceProps) {
  const isSample = mode === "sample";
  const modeQuery = isSample ? "?mode=sample" : "";

  const [tab, setTab] = useState<TabId>("home");
  const [filter, setFilter] = useState<FilterId>("all");
  const [query, setQuery] = useState("");

  const [transactions, setTransactions] =
    useState<TransactionRecord[]>(initialTransactions);
  const [customers, setCustomers] =
    useState<CustomerTrustProfile[]>(initialCustomers);
  const [metrics, setMetrics] = useState<LedgerMetrics>(initialMetrics);

  const [draft, setDraft] = useState<ParsedIntake | null>(null);
  const [draftSource, setDraftSource] = useState<IntakeSource>("voice");
  const [risk, setRisk] = useState<RiskAssessment | null>(null);

  const [parsing, setParsing] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [drawerBusy, setDrawerBusy] = useState(false);

  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [drawerAlert, setDrawerAlert] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const selectedTx =
    transactions.find((t) => t.reference === selectedRef) ?? null;

  const unpaidSorted = [...transactions]
    .filter((t) => t.balanceDue > 0)
    .sort((a, b) => {
      const daysDiff =
        daysSinceIso(b.createdAtIso, b.daysLate) -
        daysSinceIso(a.createdAtIso, a.daysLate);
      if (daysDiff !== 0) return daysDiff;
      return b.balanceDue - a.balanceDue;
    });

  const filteredSales = transactions.filter((tx) => {
    const status = describeSaleStatus(tx).tone;
    if (filter === "unpaid" && status !== "unpaid") return false;
    if (filter === "partial" && status !== "partial") return false;
    if (filter === "paid" && status !== "paid") return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      const hay = `${tx.customerName} ${tx.reference} ${tx.items.map((i) => i.name).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  function getCustomerFactText(name: string): string {
    const found = customers.find(
      (c) => c.customerName.trim().toLowerCase() === name.trim().toLowerCase(),
    );
    return found ? describeCustomerFact(found).text : "New customer";
  }

  function quickWhatsAppUrl(tx: TransactionRecord): string {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    return buildPaymentReminder(tx, tx.detectedLanguage || "pidgin", origin)
      .whatsappUrl;
  }

  async function handleParseText(input: {
    text: string;
    language: SupportedLanguage;
    source: IntakeSource;
  }) {
    setParsing(true);
    setBannerError(null);
    try {
      const res = await fetch(`/api/intake/parse${modeQuery}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error ?? "Could not read that sale.");
        return;
      }
      setDraft(data.draft);
      setDraftSource(input.source);
      setRisk(data.risk);
    } catch {
      setBannerError("Network error. Please try again.");
    } finally {
      setParsing(false);
    }
  }

  async function handleParseAudio(input: {
    blob: Blob;
    transcriptHint: string;
    language: SupportedLanguage;
  }) {
    setParsing(true);
    setBannerError(null);
    try {
      const formData = new FormData();
      formData.append("audio", input.blob, "voice-note.webm");
      formData.append("language", input.language);
      formData.append("source", "voice");
      if (input.transcriptHint) formData.append("text", input.transcriptHint);

      const res = await fetch(`/api/intake/parse${modeQuery}`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error ?? "Could not hear that clearly. Try again.");
        return;
      }
      setDraft(data.draft);
      setDraftSource("voice");
      setRisk(data.risk);
    } catch {
      setBannerError("Could not send that voice note.");
    } finally {
      setParsing(false);
    }
  }

  async function handleRunSample(sampleId: string) {
    setParsing(true);
    setBannerError(null);
    try {
      const res = await fetch(`/api/intake/parse${modeQuery}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sampleId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error ?? "Could not load that practice sale.");
        return;
      }
      setDraft(data.draft);
      setDraftSource("sample");
      setRisk(data.risk);
    } catch {
      setBannerError("Could not load that practice sale.");
    } finally {
      setParsing(false);
    }
  }

  async function handleApplyCorrection(instruction: string) {
    if (!draft) return;
    setCorrecting(true);
    setBannerError(null);
    try {
      const res = await fetch(`/api/intake/correct${modeQuery}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft, instruction }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error ?? "Could not apply that change.");
        return;
      }
      setDraft(data.draft);
      setRisk(data.risk);
    } catch {
      setBannerError("Network error while updating.");
    } finally {
      setCorrecting(false);
    }
  }

  async function handleCommit() {
    if (!draft) return;
    setCommitting(true);
    setBannerError(null);
    try {
      const res = await fetch(`/api/transactions${modeQuery}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft, source: draftSource }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error ?? "Could not save that sale.");
        return;
      }
      setTransactions((prev) => [data.transaction, ...prev]);
      setCustomers(data.customers);
      setMetrics(data.metrics);
      setDraft(null);
      setRisk(null);
      setSelectedRef(data.transaction.reference);
      setDrawerAlert({
        tone: "success",
        text: "Saved to your book. Your WhatsApp reminder and Paystack pay link are ready below.",
      });
    } catch {
      setBannerError("Network error while saving.");
    } finally {
      setCommitting(false);
    }
  }

  async function handleMarkPaid(
    tx: TransactionRecord,
    amountNaira: number,
    method: "cash" | "bank_transfer",
  ) {
    setDrawerBusy(true);
    setDrawerAlert(null);
    try {
      const res = await fetch(
        `/api/transactions/${encodeURIComponent(tx.reference)}/pay${modeQuery}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amountNaira, method }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setDrawerAlert({
          tone: "error",
          text: data.error ?? "Could not record payment.",
        });
        return;
      }
      setTransactions((prev) =>
        prev.map((item) =>
          item.reference === tx.reference ? data.transaction : item,
        ),
      );
      if (data.customers) setCustomers(data.customers);
      if (data.metrics) setMetrics(data.metrics);
      setDrawerAlert({
        tone: "success",
        text:
          data.transaction.balanceDue === 0
            ? `${tx.customerName} is now marked paid in full.`
            : `Recorded ${formatNaira(amountNaira)}. Remaining balance: ${formatNaira(data.transaction.balanceDue)}.`,
      });
    } catch {
      setDrawerAlert({ tone: "error", text: "Network error. Please try again." });
    } finally {
      setDrawerBusy(false);
    }
  }

  async function handleSimulateConfirm(tx: TransactionRecord) {
    setDrawerBusy(true);
    setDrawerAlert(null);
    try {
      const res = await fetch(`/api/demo/simulate-webhook?mode=sample`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: tx.reference }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDrawerAlert({
          tone: "error",
          text: data.message ?? "Could not confirm payment.",
        });
        return;
      }
      setTransactions((prev) =>
        prev.map((item) =>
          item.reference === tx.reference ? data.transaction : item,
        ),
      );
      if (data.customers) setCustomers(data.customers);
      if (data.metrics) setMetrics(data.metrics);
      setDrawerAlert({
        tone: "success",
        text: "Payment confirmed by Paystack. The debt is now cleared and the receipt is stamped.",
      });
    } catch {
      setDrawerAlert({ tone: "error", text: "Network error." });
    } finally {
      setDrawerBusy(false);
    }
  }

  async function handleSimulateFakeAlert(tx: TransactionRecord) {
    setDrawerBusy(true);
    setDrawerAlert(null);
    try {
      const res = await fetch(`/api/demo/simulate-webhook?mode=sample`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: tx.reference, tamperTest: true }),
      });
      const data = await res.json();
      setDrawerAlert({
        tone: "error",
        text:
          data.message ??
          "Fake alert blocked. Paystack did not confirm this payment, so the balance stays unpaid.",
      });
    } catch {
      setDrawerAlert({
        tone: "error",
        text: "Fake alert blocked. Balance stays unpaid.",
      });
    } finally {
      setDrawerBusy(false);
    }
  }

  const tabs: { id: TabId; label: string; icon: typeof Home; count?: number }[] = [
    { id: "home", label: "Home", icon: Home },
    { id: "owes", label: "Owes me", icon: ListChecks, count: unpaidSorted.length },
    { id: "customers", label: "Customers", icon: Users, count: customers.length },
  ];

  return (
    <div className="min-h-dvh bg-bg text-ink flex flex-col pb-20 md:pb-10">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-surface border-b border-line">
        <div className="mx-auto max-w-[820px] px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] font-display text-lg font-bold text-ink"
          >
            <span className="inline-flex size-8 items-center justify-center rounded-[6px] bg-surface-ink text-on-ink">
              <BookOpen className="size-4" aria-hidden="true" />
            </span>
            <span>PadiBooks</span>
          </Link>

          <div className="flex items-center gap-2">
            {isSample ? (
              <Link
                href="/book"
                className="min-h-[40px] px-3 inline-flex items-center rounded-[8px] bg-accent text-xs font-semibold text-on-ink hover:bg-accent-hover"
              >
                Start my own book
              </Link>
            ) : (
              <Link
                href="/book?mode=sample"
                className="min-h-[40px] px-3 inline-flex items-center rounded-[8px] bg-bg border border-line text-xs font-semibold text-ink hover:bg-surface-muted"
              >
                Try sample shop
              </Link>
            )}
            <Link
              href="/how-it-works"
              className="hidden sm:inline-flex min-h-[40px] px-2 items-center text-xs font-semibold text-ink-muted hover:text-ink"
            >
              How it works
            </Link>
          </div>
        </div>
      </header>

      {/* Clear Sample Shop Banner */}
      {isSample && (
        <div className="bg-info-soft border-b border-line">
          <div className="mx-auto max-w-[820px] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-info">
            <span className="font-semibold">
              Sample shop (practice data) — try voice intake, reminders, and
              payment tests freely.
            </span>
            <Link
              href="/book"
              className="font-semibold underline underline-offset-4 hover:text-ink"
            >
              Open my own empty book
            </Link>
          </div>
        </div>
      )}

      {/* Desktop Top Tabs */}
      <div className="hidden md:block bg-surface border-b border-line">
        <nav
          aria-label="Book views"
          className="mx-auto max-w-[820px] px-6 flex items-center gap-2"
        >
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setTab(t.id)}
                className={`min-h-[48px] px-4 inline-flex items-center gap-2 text-sm font-semibold border-b-2 ${
                  active
                    ? "border-accent text-ink"
                    : "border-transparent text-ink-muted hover:text-ink"
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
                <span>{t.label}</span>
                {typeof t.count === "number" && t.count > 0 && (
                  <span className="text-xs text-ink-muted tabular-nums">
                    ({t.count})
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Single-Column Content */}
      <main className="flex-1 mx-auto w-full max-w-[820px] px-4 sm:px-6 py-6 space-y-6">
        {bannerError && (
          <div
            role="alert"
            className="rounded-[8px] bg-danger-soft px-4 py-3 text-sm font-semibold text-danger flex items-center justify-between gap-3"
          >
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="min-h-[36px] px-2 text-xs underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Top Summary Tally */}
        <section className="rounded-[12px] bg-surface border border-line p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-ink-muted">
              {isSample ? "Sample shop book" : "My private book"}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-ink">
              People owe you{" "}
              <span className="tally-mark text-accent tabular-nums">
                {formatNaira(metrics.outstandingCredit)}
              </span>
            </h1>
            <p className="text-sm text-ink-muted">
              {metrics.debtorCount === 0
                ? "Nobody owes you right now."
                : `${metrics.debtorCount} ${metrics.debtorCount === 1 ? "person" : "people"}${
                    metrics.oldestUnpaidDays > 0
                      ? ` · oldest unpaid is ${metrics.oldestUnpaidDays} ${metrics.oldestUnpaidDays === 1 ? "day" : "days"} old`
                      : ""
                  }`}
            </p>
          </div>

          <div className="rounded-[8px] bg-bg px-4 py-3 sm:text-right shrink-0">
            <p className="text-xs text-ink-muted">Collected so far</p>
            <p className="font-display text-xl font-bold text-ink tabular-nums">
              {formatNaira(metrics.verifiedRevenue)}
            </p>
          </div>
        </section>

        {/* TAB 1: HOME */}
        {tab === "home" && (
          <div className="space-y-6">
            <BookIntakeCard
              isSample={isSample}
              draft={draft}
              risk={risk}
              parsing={parsing}
              correcting={correcting}
              committing={committing}
              onParseText={handleParseText}
              onParseAudio={handleParseAudio}
              onRunSample={handleRunSample}
              onChangeDraft={setDraft}
              onApplyCorrection={handleApplyCorrection}
              onCommit={handleCommit}
              onDiscard={() => {
                setDraft(null);
                setRisk(null);
              }}
            />

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-ink">
                  Who owes you
                </h2>
                {transactions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab("owes")}
                    className="min-h-[40px] px-2 text-sm font-semibold text-accent hover:underline"
                  >
                    See all sales ({transactions.length})
                  </button>
                )}
              </div>

              {unpaidSorted.length === 0 ? (
                <div className="rounded-[12px] bg-surface border border-line p-6 text-center space-y-2">
                  <p className="font-display text-lg font-bold text-ink">
                    {transactions.length === 0
                      ? "Your book is empty and ready"
                      : "All balances are paid"}
                  </p>
                  <p className="text-sm text-ink-muted max-w-[44ch] mx-auto">
                    {transactions.length === 0
                      ? "Tap the mic above and say a sale in Pidgin or English, or paste a WhatsApp order to add your first entry."
                      : "Every sale in your book has been settled."}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {unpaidSorted.map((tx) => {
                    const ageDays = daysSinceIso(tx.createdAtIso, tx.daysLate);
                    const fact = getCustomerFactText(tx.customerName);
                    return (
                      <article
                        key={tx.id}
                        className="rounded-[12px] bg-surface border border-line p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRef(tx.reference);
                                setDrawerAlert(null);
                              }}
                              className="text-left font-display text-lg font-bold text-ink hover:text-accent inline-flex items-center gap-1"
                            >
                              <span className="truncate">{tx.customerName}</span>
                              <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
                            </button>
                            <p className="text-sm text-ink-muted truncate">
                              {tx.items
                                .map((i) => `${i.quantity} × ${i.name}`)
                                .join(", ")}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="font-display text-xl font-bold text-danger tabular-nums">
                              {formatNaira(tx.balanceDue)}
                            </p>
                            <p className="text-xs text-ink-muted">
                              {tx.dueDateLabel ||
                                (ageDays > 0 ? `${ageDays}d old` : "Today")}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
                          <span className="text-xs font-semibold text-ink-muted">
                            {fact}
                          </span>
                          <div className="flex items-center gap-2">
                            <a
                              href={quickWhatsAppUrl(tx)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[42px] px-3.5 rounded-[8px] bg-accent text-xs font-semibold text-on-ink hover:bg-accent-hover inline-flex items-center gap-1.5"
                            >
                              <MessageCircle className="size-3.5" aria-hidden="true" />
                              <span>Remind on WhatsApp</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRef(tx.reference);
                                setDrawerAlert(null);
                              }}
                              className="min-h-[42px] px-3 rounded-[8px] bg-bg border border-line text-xs font-semibold text-ink hover:bg-surface-muted"
                            >
                              Details
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: ALL SALES / OWES ME */}
        {tab === "owes" && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search
                  className="size-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search customer or item"
                  aria-label="Search sales"
                  className="w-full min-h-[44px] rounded-[8px] border border-line bg-surface pl-10 pr-3 text-sm text-ink"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "unpaid", label: "Owes you" },
                    { id: "partial", label: "Part-paid" },
                    { id: "paid", label: "Paid" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`min-h-[44px] px-3.5 rounded-[8px] text-xs font-semibold ${
                      filter === f.id
                        ? "bg-surface-ink text-on-ink"
                        : "bg-surface border border-line text-ink hover:bg-surface-muted"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredSales.length === 0 ? (
              <div className="rounded-[12px] bg-surface border border-line p-8 text-center text-sm text-ink-muted">
                No matching sales in this view.
              </div>
            ) : (
              <div className="rounded-[12px] bg-surface border border-line divide-y divide-line">
                {filteredSales.map((tx) => {
                  const st = describeSaleStatus(tx);
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => {
                        setSelectedRef(tx.reference);
                        setDrawerAlert(null);
                      }}
                      className="w-full text-left p-4 sm:p-5 flex items-center justify-between gap-3 hover:bg-bg"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-display text-base font-bold text-ink truncate">
                          {tx.customerName}
                        </p>
                        <p className="text-xs text-ink-muted truncate">
                          {tx.items
                            .map((i) => `${i.quantity} × ${i.name}`)
                            .join(", ")}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <p className="font-display text-base font-bold text-ink tabular-nums">
                          {st.tone === "paid"
                            ? formatNaira(tx.totalAmount)
                            : formatNaira(tx.balanceDue)}
                        </p>
                        <p
                          className={`text-xs font-semibold ${
                            st.tone === "paid"
                              ? "text-accent"
                              : st.tone === "partial"
                                ? "text-info"
                                : "text-danger"
                          }`}
                        >
                          {st.label}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: CUSTOMERS */}
        {tab === "customers" && (
          <section className="space-y-3">
            <h2 className="font-display text-xl font-bold text-ink">
              Customers
            </h2>
            {customers.length === 0 ? (
              <div className="rounded-[12px] bg-surface border border-line p-8 text-center text-sm text-ink-muted">
                Your customer list grows automatically as you record sales.
              </div>
            ) : (
              <div className="space-y-3">
                {customers.map((c) => {
                  const fact = describeCustomerFact(c);
                  return (
                    <div
                      key={c.customerName}
                      className="rounded-[12px] bg-surface border border-line p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="font-display text-lg font-bold text-ink">
                          {c.customerName}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {c.customerPhone || "No phone saved"} · Total bought{" "}
                          <span className="font-semibold text-ink tabular-nums">
                            {formatNaira(c.totalSpent)}
                          </span>
                        </p>
                        <p
                          className={`text-xs font-semibold ${
                            fact.tone === "warn"
                              ? "text-danger"
                              : fact.tone === "good"
                                ? "text-accent"
                                : "text-ink-muted"
                          }`}
                        >
                          {fact.text}
                        </p>
                      </div>

                      <div className="sm:text-right shrink-0">
                        <p className="text-xs text-ink-muted">
                          {c.unpaidBalance > 0 ? "Owes you" : "Balance"}
                        </p>
                        <p
                          className={`font-display text-xl font-bold tabular-nums ${
                            c.unpaidBalance > 0 ? "text-danger" : "text-accent"
                          }`}
                        >
                          {c.unpaidBalance > 0
                            ? formatNaira(c.unpaidBalance)
                            : "Paid up"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-line grid grid-cols-3"
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => setTab(t.id)}
              className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                active ? "text-accent" : "text-ink-muted"
              }`}
            >
              <Icon className="size-5" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      <BookSaleDrawer
        transaction={selectedTx}
        isSample={isSample}
        busy={drawerBusy}
        inlineAlert={drawerAlert}
        onClose={() => {
          setSelectedRef(null);
          setDrawerAlert(null);
        }}
        onMarkPaid={handleMarkPaid}
        onSimulateConfirm={handleSimulateConfirm}
        onSimulateFakeAlert={handleSimulateFakeAlert}
      />
    </div>
  );
}
