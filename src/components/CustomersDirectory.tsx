"use client";

import { formatNaira } from "@/lib/naira";
import type { CustomerTrustProfile } from "@/lib/schemas";

export function CustomersDirectory({
  customers,
}: {
  customers: CustomerTrustProfile[];
}) {
  return (
    <section className="rounded-[8px] bg-surface overflow-hidden">
      <div className="px-6 py-5 space-y-1">
        <h2 className="font-display text-xl font-bold text-ink text-balance">
          Customer credit history and trust scores
        </h2>
        <p className="text-sm text-ink-muted text-pretty max-w-[65ch]">
          Calculated from verified webhooks, days late, and unpaid balances. The
          risk check reads this book before you confirm any new order.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-y border-line bg-surface-muted text-xs font-semibold text-ink-muted">
              <th className="py-3 pl-6 pr-3">Customer</th>
              <th className="py-3 px-3">Trust score</th>
              <th className="py-3 px-3">Payment record</th>
              <th className="py-3 px-3 text-right">Lifetime volume</th>
              <th className="py-3 pl-3 pr-6 text-right">Unpaid balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-sm">
            {customers.map((c) => (
              <tr
                key={c.customerName}
                className="hover:bg-bg transition-colors"
              >
                <td className="py-4 pl-6 pr-3">
                  <div className="flex items-center gap-3">
                    <div
                      aria-hidden="true"
                      className="flex size-9 shrink-0 items-center justify-center rounded-[6px] bg-surface-muted text-ink text-xs font-semibold"
                    >
                      {c.customerName
                        .split(" ")
                        .map((w) => w[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                    <div>
                      <p className="font-semibold text-ink">{c.customerName}</p>
                      <p className="text-xs text-ink-muted tabular-nums">
                        {c.customerPhone || "No phone on file"}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="py-4 px-3">
                  <div className="flex items-center gap-3">
                    <div className="w-24 h-2 rounded-[2px] bg-surface-muted overflow-hidden">
                      <div
                        className={`h-full ${
                          c.riskTier === "high"
                            ? "bg-danger"
                            : c.riskTier === "medium"
                              ? "bg-info"
                              : "bg-accent"
                        }`}
                        style={{ width: `${c.trustScore}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-ink tabular-nums">
                      {c.trustScore}/100
                    </span>
                  </div>
                </td>
                <td className="py-4 px-3 text-xs text-ink-muted">
                  {c.totalOrders} order{c.totalOrders === 1 ? "" : "s"},{" "}
                  {c.onTimeRatePercent !== null
                    ? `${c.onTimeRatePercent}% on-time`
                    : "first-time buyer"}
                  , average {c.averageDaysLate}d late
                </td>
                <td className="py-4 px-3 text-right text-sm font-semibold text-ink tabular-nums">
                  {formatNaira(c.totalSpent)}
                </td>
                <td
                  className={`py-4 pl-3 pr-6 text-right text-sm font-semibold tabular-nums ${
                    c.unpaidBalance > 0 ? "text-danger" : "text-accent"
                  }`}
                >
                  {formatNaira(c.unpaidBalance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
