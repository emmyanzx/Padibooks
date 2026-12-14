import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { formatNaira } from "@/lib/naira";
import { ledgerStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function VerifyReceiptPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const { reference } = await params;
  const decodedRef = decodeURIComponent(reference);
  const tx = await ledgerStore.getTransactionByRef(decodedRef);

  if (!tx) {
    return (
      <main className="min-h-dvh bg-bg px-4 py-12 flex items-center justify-center">
        <article className="w-full max-w-lg rounded-[8px] bg-surface border border-line overflow-hidden">
          <div className="bg-danger px-6 py-6 text-white space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
              <span>PadiBooks live dispatch gate</span>
            </div>
            <h1 className="font-display text-2xl font-bold leading-tight text-balance">
              Unknown receipt. Possible fake alert.
            </h1>
          </div>
          <div className="p-6 space-y-5">
            <p className="text-base text-ink-muted leading-relaxed text-pretty">
              Reference{" "}
              <strong className="font-semibold text-ink tabular-nums">
                {decodedRef}
              </strong>{" "}
              does not exist in the merchant’s verified ledger. Do not release
              goods based on a transfer screenshot or SMS alert.
            </p>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-surface-ink px-4 py-2.5 text-sm font-semibold text-on-ink hover:bg-ink-muted"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>Return to merchant desk</span>
            </Link>
          </div>
        </article>
      </main>
    );
  }

  const isCleared = tx.status === "cleared_to_dispatch";

  return (
    <main className="min-h-dvh bg-bg px-4 py-10 flex items-center justify-center">
      <article className="w-full max-w-xl rounded-[8px] bg-surface border border-line overflow-hidden">
        {/* Status Verdict Header */}
        <header
          className={`px-6 py-6 space-y-2 ${
            isCleared ? "bg-accent text-white" : "bg-danger text-white"
          }`}
        >
          <div className="flex items-center justify-between gap-3 text-xs font-semibold">
            <span className="inline-flex items-center gap-2">
              {isCleared ? (
                <ShieldCheck className="size-4" aria-hidden="true" />
              ) : (
                <Lock className="size-4" aria-hidden="true" />
              )}
              <span>Server-verified dispatch pass</span>
            </span>
            <span>Live ledger check</span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-balance">
            {isCleared
              ? "Cleared to dispatch"
              : "Unverified. Do not release goods."}
          </h1>
          <p className="text-sm text-white/95 text-pretty leading-relaxed">
            {isCleared
              ? "Full settlement confirmed via signed HMAC-SHA512 Paystack webhook."
              : `Waiting for ${formatNaira(tx.balanceDue)} verified settlement. Transfer screenshots and SMS alerts are not proof of payment.`}
          </p>
        </header>

        {/* Receipt Body */}
        <div className="p-6 space-y-6">
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-[6px] bg-bg p-4">
            <div>
              <dt className="text-xs text-ink-muted">Reference number</dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink tabular-nums break-all">
                {tx.reference}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Customer</dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink">
                {tx.customerName}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Verified paid</dt>
              <dd className="mt-0.5 text-lg font-semibold text-accent tabular-nums">
                {formatNaira(tx.amountPaidVerified)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Remaining balance</dt>
              <dd
                className={`mt-0.5 text-lg font-semibold tabular-nums ${
                  tx.balanceDue > 0 ? "text-danger" : "text-ink-muted"
                }`}
              >
                {formatNaira(tx.balanceDue)}
              </dd>
            </div>
          </dl>

          <div className="space-y-2">
            <h2 className="font-display text-base font-bold text-ink">
              Order items
            </h2>
            <ul className="divide-y divide-line rounded-[6px] border border-line">
              {tx.items.map((item, idx) => (
                <li
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between px-4 py-3 text-sm"
                >
                  <span className="font-semibold text-ink">
                    {item.name}{" "}
                    <span className="font-normal text-ink-muted">
                      × {item.quantity}
                    </span>
                  </span>
                  <span className="font-semibold text-ink tabular-nums">
                    {formatNaira(item.quantity * item.unitPrice)}
                  </span>
                </li>
              ))}
              <li className="flex items-center justify-between px-4 py-3 text-sm bg-bg font-semibold text-ink">
                <span>Order total</span>
                <span className="tabular-nums">
                  {formatNaira(tx.totalAmount)}
                </span>
              </li>
            </ul>
          </div>

          <div
            className={`rounded-[6px] p-4 text-xs space-y-1.5 ${
              tx.webhookVerifiedAtIso
                ? "bg-accent-soft text-accent clearance-stamp"
                : "bg-danger-soft text-danger"
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-sm">
              {tx.webhookVerifiedAtIso ? (
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {tx.webhookVerifiedAtIso
                  ? "HMAC-SHA512 settlement proof recorded"
                  : "No signed webhook settlement recorded yet"}
              </span>
            </div>
            {tx.webhookVerifiedAtIso ? (
              <p className="text-ink tabular-nums">
                Verified {new Date(tx.webhookVerifiedAtIso).toLocaleString()}.
                Signature prefix:{" "}
                <strong className="font-semibold text-accent">
                  {tx.webhookSignaturePrefix}…
                </strong>
              </p>
            ) : (
              <p className="text-ink">
                This receipt queries live server state. Reload after Paystack
                settles.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-accent underline underline-offset-2"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>Open merchant desk</span>
            </Link>
            <span className="text-xs text-ink-muted">
              PadiBooks server clearance
            </span>
          </div>
        </div>
      </article>
    </main>
  );
}
