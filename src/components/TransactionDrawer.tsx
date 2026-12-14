"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import Link from "next/link";
import {
  AlertOctagon,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lock,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import { formatNaira } from "@/lib/naira";
import {
  buildPaymentReminder,
  REMINDER_LANGUAGE_LABELS,
} from "@/lib/reminders";
import {
  SUPPORTED_INTAKE_LANGUAGES,
  type SupportedLanguage,
  type TransactionRecord,
} from "@/lib/schemas";

export function TransactionDrawer({
  transaction,
  busy,
  inlineAlert,
  onClose,
  onSimulateWebhook,
  onTestFakeAlert,
}: {
  transaction: TransactionRecord | null;
  busy: boolean;
  inlineAlert: { tone: "success" | "error"; text: string } | null;
  onClose: () => void;
  onSimulateWebhook: (tx: TransactionRecord) => Promise<void>;
  onTestFakeAlert: (tx: TransactionRecord) => Promise<void>;
}) {
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [reminderLang, setReminderLang] = useState<SupportedLanguage>("pidgin");
  const [copied, setCopied] = useState(false);

  const verifyPath = transaction
    ? `/verify/${encodeURIComponent(transaction.reference)}`
    : "";
  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000";
  const fullVerifyUrl = verifyPath ? `${origin}${verifyPath}` : "";

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (transaction) {
      window.addEventListener("keydown", onKeyDown);
    }
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [transaction, onClose]);

  useEffect(() => {
    if (!fullVerifyUrl) return;
    let mounted = true;
    QRCode.toDataURL(fullVerifyUrl, {
      width: 200,
      margin: 1,
      color: { dark: "#0F1E2E", light: "#FFFFFF" },
    })
      .then((url) => {
        if (mounted) setQrDataUrl(url);
      })
      .catch(() => {
        if (mounted) setQrDataUrl("");
      });
    return () => {
      mounted = false;
    };
  }, [fullVerifyUrl]);

  if (!transaction) return null;

  const isCleared = transaction.status === "cleared_to_dispatch";
  const reminder = buildPaymentReminder(transaction, reminderLang, origin);

  function handleCopy() {
    navigator.clipboard.writeText(reminder.message).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-surface-ink/45"
      role="dialog"
      aria-modal="true"
      aria-label={`Receipt inspector for ${transaction.reference}`}
    >
      <button
        type="button"
        onClick={onClose}
        className="flex-1 cursor-default"
        aria-label="Close inspector backdrop"
      />

      <aside className="relative w-full max-w-md h-dvh bg-surface border-l border-line flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div className="min-w-0">
            <p className="text-xs text-ink-muted tabular-nums">
              {transaction.reference}
            </p>
            <h2 className="font-display text-lg font-bold text-ink truncate">
              {transaction.customerName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] border border-line-strong text-ink hover:bg-surface-muted"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Live Dispatch Status Gate */}
          <div
            className={`rounded-[8px] p-4 space-y-1.5 ${
              isCleared
                ? "bg-accent-soft clearance-stamp"
                : "bg-danger-soft border border-danger/30"
            }`}
          >
            <div className="flex items-center gap-2">
              {isCleared ? (
                <ShieldCheck
                  className="size-4 text-accent"
                  aria-hidden="true"
                />
              ) : (
                <Lock className="size-4 text-danger" aria-hidden="true" />
              )}
              <span
                className={`text-sm font-semibold ${
                  isCleared ? "text-accent" : "text-danger"
                }`}
              >
                {isCleared
                  ? "Cleared to dispatch"
                  : "Unverified. Hold goods."}
              </span>
            </div>
            <p className="text-xs text-ink leading-relaxed text-pretty">
              {isCleared
                ? `Settled via signed HMAC-SHA512 webhook (${transaction.webhookSignaturePrefix}…). Safe to hand over order.`
                : `Waiting for ${formatNaira(transaction.balanceDue)} verified settlement. Do not accept transfer screenshots or SMS alerts as proof.`}
            </p>
          </div>

          {inlineAlert && (
            <div
              role="alert"
              className={`rounded-[6px] px-4 py-3 text-xs font-semibold flex items-start gap-2.5 ${
                inlineAlert.tone === "success"
                  ? "bg-accent-soft text-accent"
                  : "bg-danger-soft text-danger"
              }`}
            >
              {inlineAlert.tone === "success" ? (
                <CheckCircle2
                  className="size-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <AlertOctagon
                  className="size-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <span>{inlineAlert.text}</span>
            </div>
          )}

          {/* Money Tally */}
          <dl className="grid grid-cols-3 gap-3 rounded-[8px] bg-bg p-4">
            <div>
              <dt className="text-xs text-ink-muted">Order total</dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink tabular-nums">
                {formatNaira(transaction.totalAmount)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Verified</dt>
              <dd className="mt-0.5 text-sm font-semibold text-accent tabular-nums">
                {formatNaira(transaction.amountPaidVerified)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Balance</dt>
              <dd className="mt-0.5 text-sm font-semibold text-info tabular-nums">
                {formatNaira(transaction.balanceDue)}
              </dd>
            </div>
          </dl>

          {/* HMAC-SHA512 Gate Controls */}
          {!isCleared && (
            <div className="rounded-[8px] border border-line p-4 space-y-3">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-ink">
                  Test the webhook gate (demo mode)
                </h3>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Verify a properly signed Paystack event or reject a forged
                  alert with HTTP 401.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onSimulateWebhook(transaction)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[6px] bg-accent px-3.5 py-2 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                >
                  <Zap className="size-3.5" aria-hidden="true" />
                  <span>{busy ? "Verifying…" : "Verify signed webhook"}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onTestFakeAlert(transaction)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[6px] border border-danger bg-danger-soft px-3.5 py-2 text-xs font-semibold text-danger hover:bg-danger hover:text-white disabled:opacity-50"
                >
                  <ShieldAlert className="size-3.5" aria-hidden="true" />
                  <span>Test fake alert</span>
                </button>
              </div>
            </div>
          )}

          {/* Scannable Live QR Card */}
          <div className="rounded-[8px] bg-bg p-4 flex items-center gap-4">
            <div className="size-24 shrink-0 rounded-[6px] bg-surface border border-line p-1.5 flex items-center justify-center">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  width={96}
                  height={96}
                  alt={`QR receipt for ${transaction.reference}`}
                  className="size-full"
                />
              ) : (
                <span className="text-xs text-ink-muted">Loading QR</span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <h3 className="text-sm font-semibold text-ink">
                Live QR verification receipt
              </h3>
              <p className="text-xs text-ink-muted leading-snug">
                Dispatch staff scan this code to read server status directly
                instead of trusting screenshots.
              </p>
              <div className="flex flex-wrap gap-4 pt-1">
                <Link
                  href={verifyPath}
                  target="_blank"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accent underline underline-offset-2"
                >
                  <span>Open /verify pass</span>
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </Link>
                {transaction.paystackAuthorizationUrl && !isCleared && (
                  <a
                    href={transaction.paystackAuthorizationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-ink underline underline-offset-2"
                  >
                    <span>Paystack link</span>
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* 5-Language WhatsApp Chase Composer */}
          {!isCleared && (
            <div className="rounded-[8px] border border-line p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <MessageCircle
                  className="size-4 text-ink-muted"
                  aria-hidden="true"
                />
                <h3>WhatsApp balance reminder</h3>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SUPPORTED_INTAKE_LANGUAGES.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setReminderLang(lang)}
                    aria-pressed={reminderLang === lang}
                    className={`min-h-[36px] rounded-[4px] px-2.5 py-1 text-xs font-semibold ${
                      reminderLang === lang
                        ? "bg-surface-ink text-on-ink"
                        : "bg-bg text-ink-muted hover:text-ink"
                    }`}
                  >
                    {REMINDER_LANGUAGE_LABELS[lang].name}
                  </button>
                ))}
              </div>

              <p className="rounded-[6px] bg-bg p-3 text-xs text-ink leading-relaxed text-pretty">
                {reminder.message}
              </p>

              <div className="flex items-center gap-2">
                <a
                  href={reminder.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-surface-ink px-3.5 py-2 text-xs font-semibold text-on-ink hover:bg-ink-muted"
                >
                  <span>Open WhatsApp</span>
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
                >
                  {copied ? (
                    <>
                      <Check
                        className="size-3.5 text-accent"
                        aria-hidden="true"
                      />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" aria-hidden="true" />
                      <span>Copy text</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Items + Intake Source */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-ink">Order items</h3>
            <ul className="rounded-[6px] border border-line divide-y divide-line text-xs">
              {transaction.items.map((item, idx) => (
                <li
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between px-4 py-3"
                >
                  <span className="font-semibold text-ink">
                    {item.name} × {item.quantity}
                  </span>
                  <span className="font-semibold text-ink tabular-nums">
                    {formatNaira(item.quantity * item.unitPrice)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-ink-muted bg-bg rounded-[6px] p-3 leading-relaxed">
              <strong className="font-semibold text-ink">Original note:</strong>{" "}
              “{transaction.rawTranscript}”
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
