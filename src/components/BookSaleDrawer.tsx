"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  ShieldCheck,
  X,
} from "lucide-react";
import { formatNaira } from "@/lib/naira";
import { describeSaleStatus } from "@/lib/plain-labels";
import { buildPaymentReminder } from "@/lib/reminders";
import {
  BETA_LANGUAGES,
  type SupportedLanguage,
  type TransactionRecord,
} from "@/lib/schemas";

const REMINDER_LANGS: { id: SupportedLanguage; label: string }[] = [
  { id: "pidgin", label: "Pidgin" },
  { id: "english", label: "English" },
  { id: "igbo", label: "Igbo" },
  { id: "yoruba", label: "Yoruba" },
  { id: "hausa", label: "Hausa" },
];

interface BookSaleDrawerProps {
  transaction: TransactionRecord | null;
  isSample: boolean;
  busy: boolean;
  inlineAlert: { tone: "success" | "error"; text: string } | null;
  onClose: () => void;
  onMarkPaid: (
    tx: TransactionRecord,
    amountNaira: number,
    method: "cash" | "bank_transfer",
  ) => Promise<void>;
  onSimulateConfirm: (tx: TransactionRecord) => Promise<void>;
  onSimulateFakeAlert: (tx: TransactionRecord) => Promise<void>;
}

export function BookSaleDrawer({
  transaction,
  isSample,
  busy,
  inlineAlert,
  onClose,
  onMarkPaid,
  onSimulateConfirm,
  onSimulateFakeAlert,
}: BookSaleDrawerProps) {
  const [lang, setLang] = useState<SupportedLanguage>("pidgin");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<"cash" | "bank_transfer">("cash");
  const [customAmount, setCustomAmount] = useState<string>("");

  if (!transaction) return null;

  const statusInfo = describeSaleStatus(transaction);
  const isPaid = statusInfo.tone === "paid";
  const verifyPath = `/verify/${encodeURIComponent(transaction.reference)}`;
  const appOrigin =
    typeof window !== "undefined" ? window.location.origin : "";
  const fullVerifyUrl = `${appOrigin}${verifyPath}`;

  const reminder = buildPaymentReminder(transaction, lang, appOrigin);

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  const parsedCustom = Number(customAmount);
  const payAmount =
    Number.isFinite(parsedCustom) && parsedCustom >= 100
      ? Math.min(transaction.balanceDue, Math.round(parsedCustom))
      : transaction.balanceDue;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-surface-ink/50"
      role="dialog"
      aria-modal="true"
      aria-label={`Sale details for ${transaction.customerName}`}
    >
      <div
        className="flex-1"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="w-full max-w-[480px] bg-surface h-full overflow-y-auto p-5 sm:p-6 space-y-6 border-l border-line">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              {transaction.customerName}
            </h2>
            <p className="text-sm text-ink-muted">
              {transaction.customerPhone || "No phone saved"} ·{" "}
              {transaction.reference}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sale details"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[8px] bg-bg text-ink hover:bg-surface-muted"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {inlineAlert && (
          <div
            role="alert"
            className={`rounded-[8px] px-4 py-3 text-sm font-semibold ${
              inlineAlert.tone === "success"
                ? "bg-accent-soft text-accent"
                : "bg-danger-soft text-danger"
            }`}
          >
            {inlineAlert.text}
          </div>
        )}

        {/* Plain Status Card */}
        <div
          className={`rounded-[10px] p-4 space-y-1.5 ${
            statusInfo.tone === "paid"
              ? "bg-accent-soft text-accent clearance-stamp"
              : statusInfo.tone === "partial"
                ? "bg-info-soft text-info"
                : "bg-danger-soft text-danger"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-lg font-bold inline-flex items-center gap-1.5">
              {statusInfo.tone === "paid" && (
                <ShieldCheck className="size-5" aria-hidden="true" />
              )}
              <span>{statusInfo.label}</span>
            </span>
            <span className="font-display text-xl font-bold tabular-nums">
              {isPaid
                ? formatNaira(transaction.totalAmount)
                : formatNaira(transaction.balanceDue)}
            </span>
          </div>
          <p className="text-sm opacity-90">{statusInfo.detail}</p>
        </div>

        {/* Items & Totals */}
        <div className="rounded-[10px] bg-bg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-ink">What they bought</h3>
          <ul className="space-y-2 text-sm">
            {transaction.items.map((item, idx) => (
              <li
                key={`${item.name}-${idx}`}
                className="flex items-center justify-between gap-2"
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
          <div className="pt-2.5 border-t border-line flex items-center justify-between text-sm">
            <span className="text-ink-muted">Paid so far</span>
            <span className="font-semibold text-accent tabular-nums">
              {formatNaira(transaction.amountPaidVerified)}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink-muted">Balance left</span>
            <span className="font-semibold text-ink tabular-nums">
              {formatNaira(transaction.balanceDue)}
            </span>
          </div>
        </div>

        {/* WhatsApp Reminder (when unpaid) */}
        {!isPaid && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">
                Remind on WhatsApp
              </h3>
              <select
                aria-label="Reminder language"
                value={lang}
                onChange={(e) => setLang(e.target.value as SupportedLanguage)}
                className="min-h-[40px] rounded-[6px] border border-line bg-bg px-2.5 text-xs font-semibold text-ink"
              >
                {REMINDER_LANGS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                    {BETA_LANGUAGES.has(l.id) ? " (Beta)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <p className="rounded-[8px] bg-bg p-3.5 text-sm text-ink leading-relaxed">
              {reminder.message}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={reminder.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-4 rounded-[8px] bg-accent text-sm font-semibold text-on-ink hover:bg-accent-hover inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="size-4" aria-hidden="true" />
                <span>Send on WhatsApp</span>
              </a>

              {transaction.paystackAuthorizationUrl && (
                <button
                  type="button"
                  onClick={() =>
                    copyText("paylink", transaction.paystackAuthorizationUrl!)
                  }
                  className="min-h-[48px] px-4 rounded-[8px] bg-surface border border-line-strong text-sm font-semibold text-ink hover:bg-surface-muted inline-flex items-center justify-center gap-2"
                >
                  {copiedKey === "paylink" ? (
                    <>
                      <Check className="size-4 text-accent" aria-hidden="true" />
                      <span>Pay link copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-4" aria-hidden="true" />
                      <span>Copy optional pay link</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Record Cash or Direct Transfer Manually */}
        {!isPaid && (
          <div className="rounded-[10px] border border-line p-4 space-y-3">
            <h3 className="text-sm font-semibold text-ink">
              Record a bank transfer or cash payment
            </h3>
            <p className="text-xs text-ink-muted">
              Update the balance right away when they pay you directly.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="manual-pay-amount"
                  className="block text-xs font-semibold text-ink-muted mb-1"
                >
                  Amount received (₦)
                </label>
                <input
                  id="manual-pay-amount"
                  type="number"
                  inputMode="numeric"
                  placeholder={String(transaction.balanceDue)}
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-[6px] border border-line bg-bg px-3 text-sm text-ink tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="manual-pay-method"
                  className="block text-xs font-semibold text-ink-muted mb-1"
                >
                  How they paid
                </label>
                <select
                  id="manual-pay-method"
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(e.target.value as "cash" | "bank_transfer")
                  }
                  className="w-full min-h-[44px] rounded-[6px] border border-line bg-bg px-3 text-sm text-ink"
                >
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank transfer / OPay</option>
                </select>
              </div>
            </div>
            <button
              type="button"
              disabled={busy || payAmount <= 0}
              onClick={() => onMarkPaid(transaction, payAmount, payMethod)}
              className="w-full min-h-[44px] px-4 rounded-[8px] bg-surface-ink text-sm font-semibold text-on-ink hover:opacity-90 disabled:opacity-50"
            >
              {busy
                ? "Updating…"
                : `Mark ${formatNaira(payAmount)} paid`}
            </button>
          </div>
        )}

        {/* Receipt Link */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-line">
          <Link
            href={verifyPath}
            className="min-h-[44px] px-4 rounded-[8px] bg-bg text-sm font-semibold text-ink hover:bg-surface-muted inline-flex items-center gap-1.5"
          >
            <span>Open receipt page</span>
            <ExternalLink className="size-4" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => copyText("receipt", fullVerifyUrl)}
            className="min-h-[44px] px-4 rounded-[8px] bg-bg text-sm font-semibold text-ink-muted hover:text-ink inline-flex items-center gap-1.5"
          >
            {copiedKey === "receipt" ? (
              <>
                <Check className="size-4 text-accent" aria-hidden="true" />
                <span>Receipt link copied</span>
              </>
            ) : (
              <>
                <Copy className="size-4" aria-hidden="true" />
                <span>Copy receipt link</span>
              </>
            )}
          </button>
        </div>

        {/* Sample-shop-only practice test controls */}
        {isSample && !isPaid && (
          <div className="rounded-[10px] bg-bg border border-line p-4 space-y-3">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-ink">
                Practice payment test (Sample shop only)
              </h3>
              <p className="text-xs text-ink-muted">
                See what happens when Paystack confirms a real payment versus
                when someone tries a fake alert.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onSimulateConfirm(transaction)}
                className="min-h-[44px] px-3 rounded-[8px] bg-accent text-xs font-semibold text-on-ink hover:bg-accent-hover disabled:opacity-50"
              >
                {busy ? "Testing…" : "Test Paystack confirmation"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onSimulateFakeAlert(transaction)}
                className="min-h-[44px] px-3 rounded-[8px] bg-danger-soft text-xs font-semibold text-danger hover:opacity-90 disabled:opacity-50"
              >
                Test fake alert block
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
