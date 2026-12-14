"use client";

import { AlertTriangle, ChevronRight, Lock, ShieldCheck } from "lucide-react";
import { formatNaira } from "@/lib/naira";
import type { CustomerTrustProfile, TransactionRecord } from "@/lib/schemas";

export function RightSummaryRail({
  verifiedRevenue,
  outstandingCredit,
  clearedCount,
  totalCount,
  heldTransactions,
  flaggedCustomer,
  onSelectTransaction,
  onOpenCustomers,
}: {
  verifiedRevenue: number;
  outstandingCredit: number;
  clearedCount: number;
  totalCount: number;
  heldTransactions: TransactionRecord[];
  flaggedCustomer: CustomerTrustProfile | null;
  onSelectTransaction: (tx: TransactionRecord) => void;
  onOpenCustomers: () => void;
}) {
  const verifyRate =
    totalCount > 0 ? Math.round((clearedCount / totalCount) * 100) : 100;
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (verifyRate / 100) * circumference;

  return (
    <aside className="space-y-6">
      {/* Printed Vault Settlement Pass (flat cool ink, zero gradients or decorative blobs) */}
      <section className="rounded-[8px] bg-surface-ink p-6 text-on-ink space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-on-ink">
            Verified Vault Pass
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-accent px-2.5 py-1 text-xs font-semibold text-white">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Signed
          </span>
        </div>

        <div>
          <p className="text-xs text-on-ink-muted">Cleared Naira balance</p>
          <p className="mt-1 font-display text-3xl font-bold tracking-tight tabular-nums text-on-ink">
            {formatNaira(verifiedRevenue)}
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-4 pt-4 border-t border-on-ink/15 text-xs">
          <div>
            <dt className="text-on-ink-muted">Merchant reference</dt>
            <dd className="mt-0.5 font-semibold text-on-ink tabular-nums">
              PB-LAGOS-8842
            </dd>
          </div>
          <div>
            <dt className="text-on-ink-muted">Settlement rule</dt>
            <dd className="mt-0.5 font-semibold text-on-ink">
              Webhook required
            </dd>
          </div>
        </dl>
      </section>

      {/* Settlement Rate Gauge */}
      <section className="rounded-[8px] bg-surface p-6 flex items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="font-display text-base font-bold text-ink">
            Clearance rate
          </h2>
          <p className="text-sm text-ink-muted leading-snug text-pretty">
            <strong className="font-semibold text-ink">
              {clearedCount} of {totalCount}
            </strong>{" "}
            orders cleared via signed webhook.
          </p>
          <p className="text-xs font-semibold text-info tabular-nums">
            {formatNaira(outstandingCredit)} open on book
          </p>
        </div>

        <div className="relative size-20 shrink-0 flex items-center justify-center">
          <svg
            className="size-20 -rotate-90"
            viewBox="0 0 80 80"
            aria-hidden="true"
          >
            <circle
              cx="40"
              cy="40"
              r={radius}
              fill="none"
              stroke="var(--surface-muted)"
              strokeWidth="7"
            />
            <circle
              cx="40"
              cy="40"
              r={radius}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="7"
              strokeLinecap="butt"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <span className="absolute text-sm font-semibold text-ink tabular-nums">
            {verifyRate}%
          </span>
        </div>
      </section>

      {/* Attention Queue */}
      <section className="rounded-[8px] bg-surface p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-ink">
            Counter alerts
          </h2>
          <span className="rounded-[4px] bg-surface-muted px-2.5 py-0.5 text-xs font-semibold text-ink tabular-nums">
            {heldTransactions.length + (flaggedCustomer ? 1 : 0)} open
          </span>
        </div>

        <div className="space-y-3">
          {heldTransactions.slice(0, 2).map((tx) => (
            <button
              key={tx.id}
              type="button"
              onClick={() => onSelectTransaction(tx)}
              className="w-full min-h-[44px] text-left flex items-start gap-3 rounded-[6px] bg-danger-soft p-3.5 hover:bg-danger-soft/80"
            >
              <div
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-[6px] bg-danger text-white text-xs font-semibold"
              >
                {tx.customerName
                  .split(" ")
                  .map((w) => w[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink truncate">
                    {tx.customerName}
                  </p>
                  <Lock
                    className="size-3.5 text-danger shrink-0"
                    aria-hidden="true"
                  />
                </div>
                <p className="text-xs text-danger leading-snug">
                  Claimed {formatNaira(tx.balanceDue)}. Hold goods until signed
                  webhook clears.
                </p>
              </div>
              <ChevronRight
                className="size-4 text-ink-muted shrink-0 self-center"
                aria-hidden="true"
              />
            </button>
          ))}

          {flaggedCustomer && (
            <button
              type="button"
              onClick={onOpenCustomers}
              className="w-full min-h-[44px] text-left flex items-start gap-3 rounded-[6px] bg-info-soft p-3.5 hover:bg-info-soft/80"
            >
              <div
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-[6px] bg-info text-white text-xs font-semibold"
              >
                {flaggedCustomer.customerName
                  .split(" ")
                  .map((w) => w[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink truncate">
                    {flaggedCustomer.customerName}
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger tabular-nums">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    {flaggedCustomer.trustScore}/100
                  </span>
                </div>
                <p className="text-xs text-ink-muted leading-snug">
                  Owes{" "}
                  <strong className="font-semibold text-ink tabular-nums">
                    {formatNaira(flaggedCustomer.unpaidBalance)}
                  </strong>
                  {flaggedCustomer.onTimeRatePercent !== null
                    ? `, ${flaggedCustomer.onTimeRatePercent}% on-time`
                    : ", first-time buyer"}
                </p>
              </div>
              <ChevronRight
                className="size-4 text-ink-muted shrink-0 self-center"
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </section>
    </aside>
  );
}
