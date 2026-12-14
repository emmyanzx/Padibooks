"use client";

import { useMemo, useState } from "react";
import { formatNaira } from "@/lib/naira";
import type { TransactionRecord } from "@/lib/schemas";

interface BarBucket {
  id: string;
  shortLabel: string;
  dateLabel: string;
  customer: string;
  verified: number;
  unpaid: number;
}

export function CashflowChart({
  transactions,
}: {
  transactions: TransactionRecord[];
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const buckets = useMemo<BarBucket[]>(() => {
    const ordered = [...transactions].reverse().slice(-6);
    return ordered.map((tx) => {
      const parts = tx.customerName.split(" ");
      const shortName = parts[0] === "Mama" && parts[1] ? parts[1] : parts[0];
      const dateShort = new Date(tx.createdAtIso).toLocaleDateString("en-NG", {
        day: "numeric",
        month: "short",
      });
      return {
        id: tx.id,
        shortLabel: shortName,
        dateLabel: dateShort,
        customer: tx.customerName,
        verified: tx.amountPaidVerified,
        unpaid: tx.balanceDue,
      };
    });
  }, [transactions]);

  const rawMax = Math.max(
    50_000,
    ...buckets.map((b) => Math.max(b.verified, b.unpaid)),
  );
  const maxVal = Math.ceil(rawMax / 50_000) * 50_000;
  const ticks = [maxVal, Math.round(maxVal * 0.5), 0];

  const active =
    hoveredIdx !== null
      ? buckets[hoveredIdx]
      : (buckets[buckets.length - 1] ?? null);

  return (
    <section className="rounded-[8px] bg-surface p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-ink text-balance leading-snug">
            Settled receipts against open balances
          </h2>
          {active ? (
            <p className="text-sm text-ink-muted flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-ink">
                {active.customer} ({active.dateLabel})
              </span>
              <span className="font-semibold text-accent tabular-nums">
                {formatNaira(active.verified)} verified
              </span>
              {active.unpaid > 0 && (
                <span className="font-semibold text-info tabular-nums">
                  {formatNaira(active.unpaid)} open
                </span>
              )}
            </p>
          ) : (
            <p className="text-sm text-ink-muted">
              Select a column to read settled and pending amounts.
            </p>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs font-semibold text-ink-muted">
          <span className="inline-flex items-center gap-2">
            <span
              className="size-2.5 rounded-[2px] bg-surface-ink"
              aria-hidden="true"
            />
            Verified paid
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              className="size-2.5 rounded-[2px] bg-info"
              aria-hidden="true"
            />
            Credit or held
          </span>
        </div>
      </div>

      <div className="relative pt-2">
        {/* Ledger horizontal guidelines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-2 bottom-10 flex flex-col justify-between"
        >
          {ticks.map((tick) => {
            const label =
              tick === 0
                ? "₦0"
                : tick >= 1_000_000
                  ? `₦${(tick / 1_000_000).toFixed(1)}m`
                  : `₦${Math.round(tick / 1_000)}k`;
            return (
              <div key={tick} className="flex items-center gap-3">
                <span className="w-12 text-right text-xs text-ink-muted tabular-nums">
                  {label}
                </span>
                <div className="flex-1 border-b border-dashed border-line" />
              </div>
            );
          })}
        </div>

        {/* Columns */}
        <div
          className="relative z-10 grid gap-3 sm:gap-5 pl-16 pr-2 items-end h-48"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, buckets.length)}, minmax(0, 1fr))`,
          }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {buckets.map((b, idx) => {
            const verifiedPct = Math.round((b.verified / maxVal) * 100);
            const unpaidPct = Math.round((b.unpaid / maxVal) * 100);
            const isHovered = hoveredIdx === idx;
            return (
              <button
                key={b.id}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                className="flex flex-col items-center justify-end h-full text-center rounded-[4px]"
              >
                <div className="w-full max-w-[44px] flex items-end justify-center gap-1.5 h-[132px]">
                  <div
                    className={`w-1/2 rounded-t-[3px] ${
                      isHovered ? "bg-accent" : "bg-surface-ink"
                    }`}
                    style={{
                      height: `${Math.max(verifiedPct, b.verified > 0 ? 8 : 0)}%`,
                    }}
                  />
                  <div
                    className={`w-1/2 rounded-t-[3px] ${
                      isHovered ? "bg-info" : "bg-info/75"
                    }`}
                    style={{
                      height: `${Math.max(unpaidPct, b.unpaid > 0 ? 8 : 0)}%`,
                    }}
                  />
                </div>
                <div className="mt-2 leading-snug">
                  <p
                    className={`text-xs font-semibold truncate ${
                      isHovered ? "text-ink" : "text-ink-muted"
                    }`}
                  >
                    {b.shortLabel}
                  </p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {b.dateLabel}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
