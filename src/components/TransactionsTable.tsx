"use client";

import { useMemo, useState } from "react";
import {
  ChevronRight,
  Clock,
  Lock,
  QrCode,
  Search,
  ShieldCheck,
} from "lucide-react";
import { formatNaira } from "@/lib/naira";
import type { TransactionRecord, TransactionStatus } from "@/lib/schemas";

type StatusFilter = "all" | TransactionStatus;

const FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "awaiting_settlement", label: "Held" },
  { id: "partial_credit", label: "Credit due" },
  { id: "cleared_to_dispatch", label: "Cleared" },
];

export function TransactionsTable({
  transactions,
  selectedRef,
  onSelectTransaction,
  title = "Recent ledger entries",
  compact = false,
}: {
  transactions: TransactionRecord[];
  selectedRef: string | null;
  onSelectTransaction: (tx: TransactionRecord) => void;
  title?: string;
  compact?: boolean;
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter !== "all" && tx.status !== statusFilter) return false;
      if (!q) return true;
      return (
        tx.customerName.toLowerCase().includes(q) ||
        tx.reference.toLowerCase().includes(q) ||
        tx.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [transactions, statusFilter, query]);

  return (
    <section className="rounded-[8px] bg-surface overflow-hidden">
      {/* Header + Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-lg font-bold text-ink text-balance">
            {title}
          </h2>
          <div
            role="group"
            aria-label="Filter by settlement status"
            className="flex flex-wrap items-center gap-1 rounded-[6px] bg-bg p-1"
          >
            {FILTERS.map((f) => {
              const active = statusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  aria-pressed={active}
                  className={`min-h-[36px] rounded-[4px] px-2.5 py-1 text-xs font-semibold ${
                    active
                      ? "bg-surface text-ink"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative w-full sm:w-52">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customer or ref"
            aria-label="Search ledger entries"
            className="w-full min-h-[44px] rounded-[6px] border border-line-strong bg-surface pl-9 pr-3 py-2 text-xs text-ink placeholder:text-ink-muted"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border-t border-line px-6 py-12 text-center space-y-3">
          <p className="text-base font-semibold text-ink">
            No matching ledger entries
          </p>
          <p className="text-sm text-ink-muted">
            Reset the filters or log a new voice or WhatsApp order above.
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter("all");
              setQuery("");
            }}
            className="inline-flex min-h-[44px] items-center rounded-[6px] border border-line-strong bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-line bg-surface-muted text-xs font-semibold text-ink-muted">
                <th className="py-3 pl-6 pr-2">Customer and reference</th>
                {!compact && (
                  <th className="py-3 px-2 hidden xl:table-cell">Order</th>
                )}
                <th className="py-3 px-2">Status</th>
                {compact ? (
                  <th className="py-3 px-2 text-right">Verified and due</th>
                ) : (
                  <>
                    <th className="py-3 px-2 text-right">Verified</th>
                    <th className="py-3 px-2 text-right">Balance</th>
                  </>
                )}
                <th className="py-3 pl-2 pr-6 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {filtered.map((tx) => {
                const isSelected = selectedRef === tx.reference;
                const isCleared = tx.status === "cleared_to_dispatch";
                const isHeld = tx.status === "awaiting_settlement";

                return (
                  <tr
                    key={tx.id}
                    onClick={() => onSelectTransaction(tx)}
                    className={`cursor-pointer ${
                      isSelected ? "bg-accent-soft" : "hover:bg-bg"
                    }`}
                  >
                    <td className="py-3.5 pl-6 pr-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          aria-hidden="true"
                          className="flex size-9 shrink-0 items-center justify-center rounded-[6px] bg-surface-muted text-ink text-xs font-semibold"
                        >
                          {tx.customerName
                            .split(" ")
                            .map((w) => w[0])
                            .join("")
                            .slice(0, 2)
                            .toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">
                            {tx.customerName}
                          </p>
                          <p className="text-xs text-ink-muted truncate tabular-nums">
                            {tx.reference} ({tx.detectedLanguage})
                          </p>
                        </div>
                      </div>
                    </td>

                    {!compact && (
                      <td className="py-3.5 px-2 hidden xl:table-cell max-w-[220px]">
                        <p className="text-xs font-semibold text-ink truncate">
                          {tx.items
                            .map((i) => `${i.quantity}× ${i.name}`)
                            .join(", ")}
                        </p>
                        <p className="text-xs text-ink-muted tabular-nums">
                          {formatNaira(tx.totalAmount)}
                        </p>
                      </td>
                    )}

                    <td className="py-3.5 px-2 whitespace-nowrap">
                      {isCleared ? (
                        <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                          <ShieldCheck
                            className="size-3.5"
                            aria-hidden="true"
                          />
                          Cleared
                        </span>
                      ) : isHeld ? (
                        <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-danger-soft px-2.5 py-1 text-xs font-semibold text-danger">
                          <Lock className="size-3.5" aria-hidden="true" />
                          Held
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-info-soft px-2.5 py-1 text-xs font-semibold text-info">
                          <Clock className="size-3.5" aria-hidden="true" />
                          {tx.dueDateLabel || "Credit"}
                        </span>
                      )}
                    </td>

                    {compact ? (
                      <td className="py-3.5 px-2 text-right whitespace-nowrap">
                        <p className="text-xs font-semibold text-ink tabular-nums">
                          {formatNaira(tx.amountPaidVerified)}
                        </p>
                        {tx.balanceDue > 0 ? (
                          <p className="text-xs font-semibold text-info tabular-nums">
                            {formatNaira(tx.balanceDue)} due
                          </p>
                        ) : (
                          <p className="text-xs text-accent">Paid in full</p>
                        )}
                      </td>
                    ) : (
                      <>
                        <td className="py-3.5 px-2 text-right text-sm font-semibold text-ink tabular-nums whitespace-nowrap">
                          {formatNaira(tx.amountPaidVerified)}
                        </td>
                        <td
                          className={`py-3.5 px-2 text-right text-sm font-semibold tabular-nums whitespace-nowrap ${
                            tx.balanceDue > 0 ? "text-info" : "text-ink-muted"
                          }`}
                        >
                          {formatNaira(tx.balanceDue)}
                        </td>
                      </>
                    )}

                    <td className="py-3.5 pl-2 pr-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTransaction(tx);
                        }}
                        className={`inline-flex min-h-[44px] items-center gap-1 rounded-[6px] border px-3 py-1.5 text-xs font-semibold ${
                          isSelected
                            ? "border-surface-ink bg-surface-ink text-on-ink"
                            : "border-line-strong bg-surface text-ink hover:bg-surface-muted"
                        }`}
                      >
                        <QrCode className="size-3.5" aria-hidden="true" />
                        <span>Inspect</span>
                        <ChevronRight className="size-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
