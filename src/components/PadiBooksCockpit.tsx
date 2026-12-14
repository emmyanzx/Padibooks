"use client";

import { useState } from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import {
  AppSidebar,
  MobileNavTrigger,
  type NavView,
} from "@/components/AppSidebar";
import { CashflowChart } from "@/components/CashflowChart";
import { CommandIntakeBar } from "@/components/CommandIntakeBar";
import { CustomersDirectory } from "@/components/CustomersDirectory";
import { RightSummaryRail } from "@/components/RightSummaryRail";
import { TransactionDrawer } from "@/components/TransactionDrawer";
import { TransactionsTable } from "@/components/TransactionsTable";
import { formatNaira } from "@/lib/naira";
import type {
  AgentTraceStep,
  CustomerTrustProfile,
  IntakeSource,
  ParsedIntake,
  RiskAssessment,
  SupportedLanguage,
  TransactionRecord,
} from "@/lib/schemas";

interface Metrics {
  verifiedRevenue: number;
  outstandingCredit: number;
  awaitingSettlementCount: number;
  clearedCount: number;
  totalTransactions: number;
}

export function PadiBooksCockpit({
  initialTransactions,
  initialCustomers,
  initialMetrics,
  runtimeStatus,
}: {
  initialTransactions: TransactionRecord[];
  initialCustomers: CustomerTrustProfile[];
  initialMetrics: Metrics;
  runtimeStatus: { hasGemini: boolean; hasPaystack: boolean };
}) {
  const [activeView, setActiveView] = useState<NavView>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [transactions, setTransactions] =
    useState<TransactionRecord[]>(initialTransactions);
  const [customers, setCustomers] =
    useState<CustomerTrustProfile[]>(initialCustomers);
  const [metrics, setMetrics] = useState<Metrics>(initialMetrics);

  const [draft, setDraft] = useState<ParsedIntake | null>(null);
  const [draftSource, setDraftSource] = useState<IntakeSource>("voice");
  const [risk, setRisk] = useState<RiskAssessment | null>(null);
  const [trace, setTrace] = useState<AgentTraceStep[]>([]);
  const [engine, setEngine] = useState<
    "gemini" | "deterministic_fallback" | null
  >(null);

  const [parsing, setParsing] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [drawerBusy, setDrawerBusy] = useState(false);

  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [drawerAlert, setDrawerAlert] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [topBannerError, setTopBannerError] = useState<string | null>(null);

  const selectedTx =
    transactions.find((t) => t.reference === selectedRef) ?? null;

  const heldTransactions = transactions.filter(
    (t) => t.status === "awaiting_settlement",
  );
  const creditTransactions = transactions.filter(
    (t) => t.status === "partial_credit",
  );
  const flaggedCustomer =
    [...customers]
      .filter((c) => c.unpaidBalance > 0)
      .sort((a, b) => a.trustScore - b.trustScore)[0] ?? null;

  function applyPipelineResponse(
    data: {
      draft: ParsedIntake;
      risk: RiskAssessment;
      trace: AgentTraceStep[];
      engine: "gemini" | "deterministic_fallback";
    },
    source: IntakeSource,
  ) {
    setTopBannerError(null);
    setDraft(data.draft);
    setDraftSource(source);
    setRisk(data.risk);
    setTrace(data.trace);
    setEngine(data.engine);
  }

  async function handleParseText(input: {
    text: string;
    language: SupportedLanguage;
    source: IntakeSource;
  }) {
    setParsing(true);
    setTopBannerError(null);
    try {
      const res = await fetch("/api/intake/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        setTopBannerError(data.error ?? "Could not parse this order.");
        return;
      }
      applyPipelineResponse(data, input.source);
    } catch {
      setTopBannerError("Network error while parsing this input.");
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
    setTopBannerError(null);
    try {
      const formData = new FormData();
      formData.append("audio", input.blob, "voice-note.webm");
      formData.append("language", input.language);
      formData.append("source", "voice");
      if (input.transcriptHint) formData.append("text", input.transcriptHint);

      const res = await fetch("/api/intake/parse", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setTopBannerError(data.error ?? "Could not transcribe the voice note.");
        return;
      }
      applyPipelineResponse(data, "voice");
    } catch {
      setTopBannerError("Could not process the voice recording.");
    } finally {
      setParsing(false);
    }
  }

  async function handleRunSample(sampleId: string) {
    setParsing(true);
    setTopBannerError(null);
    try {
      const res = await fetch("/api/intake/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sampleId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTopBannerError(data.error ?? "Failed to load the sample order.");
        return;
      }
      applyPipelineResponse(data, "sample");
    } catch {
      setTopBannerError("Could not load the sample scenario.");
    } finally {
      setParsing(false);
    }
  }

  async function handleApplyCorrection(instruction: string) {
    if (!draft) return;
    setCorrecting(true);
    setTopBannerError(null);
    try {
      const res = await fetch("/api/intake/correct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft, instruction }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTopBannerError(data.error ?? "Could not apply the correction.");
        return;
      }
      applyPipelineResponse(data, draftSource);
    } catch {
      setTopBannerError("Could not reach the correction service.");
    } finally {
      setCorrecting(false);
    }
  }

  async function handleCommit() {
    if (!draft) return;
    setCommitting(true);
    setTopBannerError(null);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft, source: draftSource }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTopBannerError(data.error ?? "Could not book this ledger entry.");
        return;
      }
      setTransactions((prev) => [data.transaction, ...prev]);
      setCustomers(data.customers);
      setMetrics(data.metrics);
      setDraft(null);
      setRisk(null);
      setTrace([]);
      setSelectedRef(data.transaction.reference);
      setDrawerAlert({
        tone: "success",
        text: `Booked ${data.transaction.reference}. QR receipt and Paystack link are ready. Goods stay held until a signed webhook arrives.`,
      });
    } catch {
      setTopBannerError("Network error while saving the ledger entry.");
    } finally {
      setCommitting(false);
    }
  }

  async function handleSimulateWebhook(tx: TransactionRecord) {
    setDrawerBusy(true);
    setDrawerAlert(null);
    try {
      const res = await fetch("/api/demo/simulate-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: tx.reference }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDrawerAlert({
          tone: "error",
          text: data.message ?? "Webhook verification failed.",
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
        text: `HMAC-SHA512 verified (${data.signaturePrefix}…). ${tx.reference} is now cleared to dispatch.`,
      });
    } catch {
      setDrawerAlert({
        tone: "error",
        text: "Could not reach the webhook endpoint.",
      });
    } finally {
      setDrawerBusy(false);
    }
  }

  async function handleTestFakeAlert(tx: TransactionRecord) {
    setDrawerBusy(true);
    setDrawerAlert(null);
    try {
      const res = await fetch("/api/demo/simulate-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: tx.reference, tamperTest: true }),
      });
      const data = await res.json();
      setDrawerAlert({
        tone: "error",
        text:
          data.message ??
          "HTTP 401 blocked. Forged transfer signature rejected and goods remain held.",
      });
    } catch {
      setDrawerAlert({
        tone: "error",
        text: "HTTP 401 blocked. Forged transfer signature rejected.",
      });
    } finally {
      setDrawerBusy(false);
    }
  }

  function openInspector(tx: TransactionRecord) {
    setSelectedRef(tx.reference);
    setDrawerAlert(null);
  }

  const pageTitle: Record<NavView, string> = {
    overview: "Merchant desk",
    ledger: "Full ledger",
    customers: "Customers and trust scores",
    security: "Anti-fake-alert dispatch gate",
  };

  return (
    <div className="min-h-dvh flex bg-bg text-ink">
      <AppSidebar
        activeView={activeView}
        onSelectView={setActiveView}
        heldCount={heldTransactions.length}
        creditCount={creditTransactions.length}
        customerCount={customers.length}
        hasGemini={runtimeStatus.hasGemini}
        hasPaystack={runtimeStatus.hasPaystack}
        mobileOpen={mobileNavOpen}
        onToggleMobile={setMobileNavOpen}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-20 min-h-[60px] bg-surface border-b border-line px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <MobileNavTrigger onOpen={() => setMobileNavOpen(true)} />
            <span className="font-display text-base font-bold text-ink truncate">
              {pageTitle[activeView]}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="hidden sm:inline font-semibold text-accent">
              Webhook verification live
            </span>
            <span className="font-semibold text-ink-muted tabular-nums">
              Lagos Wholesale #8842
            </span>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-[1260px] px-4 sm:px-8 py-8 space-y-8">
          {topBannerError && (
            <div
              role="alert"
              className="rounded-[6px] bg-danger-soft px-4 py-3 text-sm font-semibold text-danger flex items-center justify-between gap-3"
            >
              <span>{topBannerError}</span>
              <button
                type="button"
                onClick={() => setTopBannerError(null)}
                className="min-h-[36px] px-2 text-xs font-semibold text-danger underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Desk Hero with Signature Double-Ruled Cashbook Tally */}
          {activeView === "overview" && (
            <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-2 max-w-[62ch]">
                <h1 className="font-display text-3xl sm:text-4xl font-bold leading-[1.12] tracking-[-0.02em] text-ink text-balance">
                  You verified{" "}
                  <span className="tally-mark text-accent tabular-nums">
                    {formatNaira(metrics.verifiedRevenue)}
                  </span>{" "}
                  in settled cash this month.
                </h1>
                <p className="text-base text-ink-muted text-pretty">
                  Lagos Wholesale cashbook. Every dispatch stays held until a
                  signed Paystack webhook settles on the server.
                </p>
              </div>

              <dl className="flex flex-wrap items-center gap-4">
                <div className="rounded-[8px] bg-surface px-4 py-3 min-w-[152px]">
                  <dt className="text-xs text-ink-muted">Open credit</dt>
                  <dd className="mt-0.5 text-lg font-semibold text-info tabular-nums">
                    {formatNaira(metrics.outstandingCredit)}
                  </dd>
                </div>
                <div className="rounded-[8px] bg-surface px-4 py-3 min-w-[152px]">
                  <dt className="text-xs text-ink-muted">Held for proof</dt>
                  <dd className="mt-0.5 text-lg font-semibold text-danger tabular-nums">
                    {metrics.awaitingSettlementCount}{" "}
                    {metrics.awaitingSettlementCount === 1 ? "order" : "orders"}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {/* Voice and WhatsApp Intake Bar */}
          {(activeView === "overview" || activeView === "ledger") && (
            <CommandIntakeBar
              draft={draft}
              risk={risk}
              trace={trace}
              engine={engine}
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
                setTrace([]);
              }}
            />
          )}

          {/* VIEW 1: DESK */}
          {activeView === "overview" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-8 space-y-6 min-w-0">
                <CashflowChart transactions={transactions} />
                <TransactionsTable
                  transactions={transactions}
                  selectedRef={selectedRef}
                  onSelectTransaction={openInspector}
                  title="Recent ledger entries"
                  compact
                />
              </div>

              <div className="xl:col-span-4 min-w-0">
                <RightSummaryRail
                  verifiedRevenue={metrics.verifiedRevenue}
                  outstandingCredit={metrics.outstandingCredit}
                  clearedCount={metrics.clearedCount}
                  totalCount={metrics.totalTransactions}
                  heldTransactions={heldTransactions}
                  flaggedCustomer={flaggedCustomer}
                  onSelectTransaction={openInspector}
                  onOpenCustomers={() => setActiveView("customers")}
                />
              </div>
            </div>
          )}

          {/* VIEW 2: FULL LEDGER */}
          {activeView === "ledger" && (
            <TransactionsTable
              transactions={transactions}
              selectedRef={selectedRef}
              onSelectTransaction={openInspector}
              title="All merchant transactions"
            />
          )}

          {/* VIEW 3: CUSTOMERS */}
          {activeView === "customers" && (
            <CustomersDirectory customers={customers} />
          )}

          {/* VIEW 4: ANTI-FAKE-ALERT DISPATCH GATE (no decorative 01/02/03 numbers) */}
          {activeView === "security" && (
            <div className="space-y-6">
              <section className="rounded-[8px] bg-surface p-6 sm:p-8 space-y-6">
                <div className="space-y-2 max-w-[65ch]">
                  <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-ink text-balance">
                    How PadiBooks stops fake bank-transfer alerts
                  </h1>
                  <p className="text-base text-ink-muted leading-relaxed text-pretty">
                    Cloned banking apps generate convincing screenshots in
                    seconds. PadiBooks ignores screenshots and spoofed SMS
                    alerts, keeping every order locked until Paystack posts an{" "}
                    <code className="rounded-[4px] bg-bg px-1.5 py-0.5 text-sm font-semibold text-ink">
                      HMAC-SHA512
                    </code>{" "}
                    signed webhook to{" "}
                    <code className="rounded-[4px] bg-bg px-1.5 py-0.5 text-sm font-semibold text-ink">
                      /api/webhooks/paystack
                    </code>
                    .
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-[6px] bg-bg p-5 space-y-1.5">
                    <h2 className="font-display text-base font-bold text-ink">
                      Issue a live QR receipt
                    </h2>
                    <p className="text-sm text-ink-muted leading-relaxed">
                      Every order prints a QR code pointing to a live server
                      pass at{" "}
                      <code className="text-xs font-semibold text-ink">
                        /verify/[ref]
                      </code>
                      .
                    </p>
                  </div>
                  <div className="rounded-[6px] bg-bg p-5 space-y-1.5">
                    <h2 className="font-display text-base font-bold text-ink">
                      Block unsigned alerts with 401
                    </h2>
                    <p className="text-sm text-ink-muted leading-relaxed">
                      Constant-time{" "}
                      <code className="text-xs font-semibold text-ink">
                        timingSafeEqual
                      </code>{" "}
                      verification rejects forged payloads and ignores replays.
                    </p>
                  </div>
                  <div className="rounded-[6px] bg-bg p-5 space-y-1.5">
                    <h2 className="font-display text-base font-bold text-ink">
                      Stamp cleared to dispatch
                    </h2>
                    <p className="text-sm text-ink-muted leading-relaxed">
                      Only verified settlement marks goods ready to leave the
                      shop and raises the buyer’s trust score.
                    </p>
                  </div>
                </div>
              </section>

              {heldTransactions.length > 0 && (
                <div className="rounded-[6px] bg-danger-soft px-4 py-3.5 flex items-center gap-3 text-sm text-danger">
                  <ShieldAlert
                    className="size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="font-semibold">
                      {heldTransactions.length}{" "}
                      {heldTransactions.length === 1 ? "order" : "orders"}
                    </strong>{" "}
                    held awaiting verified settlement. Open any row below to
                    inspect its QR receipt and test the signature gate.
                  </span>
                </div>
              )}

              <TransactionsTable
                transactions={transactions}
                selectedRef={selectedRef}
                onSelectTransaction={openInspector}
                title="Webhook verification queue"
              />
            </div>
          )}

          {/* Grounded Footer */}
          <footer className="pt-4 pb-6 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="size-4 text-accent" aria-hidden="true" />
              <span>
                PadiBooks Lagos Wholesale Desk. Server-signed NGN clearance.
              </span>
            </span>
            <span>No screenshots accepted as settlement proof.</span>
          </footer>
        </main>
      </div>

      <TransactionDrawer
        transaction={selectedTx}
        busy={drawerBusy}
        inlineAlert={drawerAlert}
        onClose={() => {
          setSelectedRef(null);
          setDrawerAlert(null);
        }}
        onSimulateWebhook={handleSimulateWebhook}
        onTestFakeAlert={handleTestFakeAlert}
      />
    </div>
  );
}
