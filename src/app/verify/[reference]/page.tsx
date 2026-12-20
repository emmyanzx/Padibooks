import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, ExternalLink, ShieldAlert, ShieldCheck } from "lucide-react";
import { formatNaira } from "@/lib/naira";
import { describeSaleStatus } from "@/lib/plain-labels";
import { findTransactionGlobally } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function VerifyReferencePage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const { reference } = await params;
  const decoded = decodeURIComponent(reference);
  const tx = await findTransactionGlobally(decoded);

  if (!tx) {
    notFound();
  }

  const statusInfo = describeSaleStatus(tx);
  const isPaid = statusInfo.tone === "paid";

  return (
    <div className="min-h-dvh bg-bg text-ink flex flex-col">
      <header className="bg-surface border-b border-line">
        <div className="mx-auto max-w-[680px] px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] font-display text-lg font-bold text-ink"
          >
            <span className="inline-flex size-8 items-center justify-center rounded-[6px] bg-surface-ink text-on-ink">
              <BookOpen className="size-4" aria-hidden="true" />
            </span>
            <span>PadiBooks receipt</span>
          </Link>
          <Link
            href="/book"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back to book</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[680px] px-4 sm:px-6 py-8 space-y-6">
        <section
          className={`rounded-[12px] p-6 space-y-3 ${
            isPaid
              ? "bg-accent-soft text-accent clearance-stamp"
              : "bg-danger-soft text-danger"
          }`}
        >
          <div className="inline-flex items-center gap-2 font-display text-2xl font-bold">
            {isPaid ? (
              <ShieldCheck className="size-6 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldAlert className="size-6 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isPaid ? statusInfo.label : "Not paid yet"}
            </span>
          </div>

          <p className="text-base leading-relaxed">
            {isPaid
              ? statusInfo.detail
              : `Balance remaining: ${formatNaira(tx.balanceDue)}. This page updates automatically as soon as payment is confirmed through Paystack.`}
          </p>

          {!isPaid && tx.paystackAuthorizationUrl && (
            <div className="pt-2">
              <a
                href={tx.paystackAuthorizationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-5 rounded-[8px] bg-accent text-base font-semibold text-on-ink hover:bg-accent-hover inline-flex items-center justify-center gap-2"
              >
                <span>Pay {formatNaira(tx.balanceDue)} with Paystack</span>
                <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            </div>
          )}
        </section>

        <section className="rounded-[12px] bg-surface border border-line p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line">
            <div>
              <p className="text-xs text-ink-muted">Customer</p>
              <h1 className="font-display text-2xl font-bold text-ink">
                {tx.customerName}
              </h1>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-ink-muted">Receipt number</p>
              <p className="text-sm font-semibold text-ink tabular-nums">
                {tx.reference}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <h2 className="text-sm font-semibold text-ink">Items</h2>
            <ul className="space-y-2 text-sm">
              {tx.items.map((item, idx) => (
                <li
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="text-ink">
                    {item.quantity} × {item.name}
                  </span>
                  <span className="font-semibold text-ink tabular-nums">
                    {formatNaira(item.unitPrice * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <dl className="pt-4 border-t border-line space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-ink-muted">Total</dt>
              <dd className="font-semibold text-ink tabular-nums">
                {formatNaira(tx.totalAmount)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-ink-muted">Paid so far</dt>
              <dd className="font-semibold text-accent tabular-nums">
                {formatNaira(tx.amountPaidVerified)}
              </dd>
            </div>
            <div className="flex items-center justify-between text-base pt-2 border-t border-line">
              <dt className="font-semibold text-ink">Balance left</dt>
              <dd className="font-display text-xl font-bold text-ink tabular-nums">
                {formatNaira(tx.balanceDue)}
              </dd>
            </div>
          </dl>
        </section>
      </main>
    </div>
  );
}
