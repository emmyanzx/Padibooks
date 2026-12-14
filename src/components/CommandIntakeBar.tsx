"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CornerDownLeft,
  ListChecks,
  Mic,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
} from "lucide-react";
import { formatNaira } from "@/lib/naira";
import { DEMO_SAMPLES } from "@/lib/samples";
import {
  BETA_LANGUAGES,
  SUPPORTED_INTAKE_LANGUAGES,
  type AgentTraceStep,
  type IntakeSource,
  type ParsedIntake,
  type RiskAssessment,
  type SupportedLanguage,
} from "@/lib/schemas";

const LANG_DISPLAY: Record<SupportedLanguage, string> = {
  pidgin: "Pidgin",
  english: "English",
  igbo: "Igbo",
  yoruba: "Yoruba",
  hausa: "Hausa",
};

const QUICK_CORRECTIONS = [
  "No, it was 3 bags, not 4",
  "He paid 180k instead",
  "Due Monday",
];

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

export function CommandIntakeBar({
  draft,
  risk,
  trace,
  engine,
  parsing,
  correcting,
  committing,
  onParseText,
  onParseAudio,
  onRunSample,
  onChangeDraft,
  onApplyCorrection,
  onCommit,
  onDiscard,
}: {
  draft: ParsedIntake | null;
  risk: RiskAssessment | null;
  trace: AgentTraceStep[];
  engine: "gemini" | "deterministic_fallback" | null;
  parsing: boolean;
  correcting: boolean;
  committing: boolean;
  onParseText: (input: {
    text: string;
    language: SupportedLanguage;
    source: IntakeSource;
  }) => Promise<void>;
  onParseAudio: (input: {
    blob: Blob;
    transcriptHint: string;
    language: SupportedLanguage;
  }) => Promise<void>;
  onRunSample: (sampleId: string) => Promise<void>;
  onChangeDraft: (next: ParsedIntake) => void;
  onApplyCorrection: (instruction: string) => Promise<void>;
  onCommit: () => Promise<void>;
  onDiscard: () => void;
}) {
  const [language, setLanguage] = useState<SupportedLanguage>("pidgin");
  const [commandText, setCommandText] = useState("");
  const [correctionText, setCorrectionText] = useState("");
  const [recording, setRecording] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [micError, setMicError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef("");

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function startRecording() {
    setMicError(null);
    setLiveTranscript("");
    transcriptRef.current = "";

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size > 0) {
          await onParseAudio({
            blob,
            transcriptHint: transcriptRef.current.trim(),
            language,
          });
        }
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);

      const SpeechCtor =
        (
          window as unknown as {
            SpeechRecognition?: new () => SpeechRecognitionLike;
            webkitSpeechRecognition?: new () => SpeechRecognitionLike;
          }
        ).SpeechRecognition ??
        (
          window as unknown as {
            webkitSpeechRecognition?: new () => SpeechRecognitionLike;
          }
        ).webkitSpeechRecognition;

      if (SpeechCtor) {
        try {
          const sr = new SpeechCtor();
          sr.continuous = true;
          sr.interimResults = true;
          sr.lang = "en-NG";
          sr.onresult = (event) => {
            const parts: string[] = [];
            for (let i = 0; i < event.results.length; i++) {
              parts.push(event.results[i][0].transcript);
            }
            const joined = parts.join(" ").trim();
            transcriptRef.current = joined;
            setLiveTranscript(joined);
          };
          sr.start();
          speechRef.current = sr;
        } catch {
          // ignore browser speech recognition fallback errors
        }
      }
    } catch {
      setMicError(
        "Microphone access is blocked in this browser. Paste a WhatsApp order or load a sample below.",
      );
      setRecording(false);
    }
  }

  function stopRecording() {
    setRecording(false);
    try {
      speechRef.current?.stop();
    } catch {
      // ignore
    }
    speechRef.current = null;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  }

  async function handleSubmitCommand(e: React.FormEvent) {
    e.preventDefault();
    if (!commandText.trim() || parsing) return;
    const text = commandText.trim();
    const looksLikeWhatsapp =
      /customer:|pls send|delivery|lekki|hoodie|\b0[789][01]\d{8}\b/i.test(text);
    await onParseText({
      text,
      language,
      source: looksLikeWhatsapp ? "whatsapp" : "voice",
    });
  }

  function updateAmounts(nextTotal: number, nextPaid: number) {
    if (!draft) return;
    const safeTotal = Math.max(100, Math.round(nextTotal));
    const safePaid = Math.min(safeTotal, Math.max(0, Math.round(nextPaid)));
    onChangeDraft({
      ...draft,
      totalAmount: safeTotal,
      amountPaidNow: safePaid,
      balanceDue: safeTotal - safePaid,
    });
  }

  async function handleCorrectionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!correctionText.trim() || correcting) return;
    const cmd = correctionText.trim();
    setCorrectionText("");
    await onApplyCorrection(cmd);
  }

  return (
    <section
      aria-label="Log an order by voice or WhatsApp text"
      className="rounded-[8px] bg-surface overflow-hidden"
    >
      <div className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label
            htmlFor="order-intake-input"
            className="font-display text-base font-bold text-ink"
          >
            Log a sale by voice or WhatsApp message
          </label>

          <div
            role="group"
            aria-label="Intake language"
            className="flex flex-wrap items-center gap-1 rounded-[6px] bg-bg p-1"
          >
            {SUPPORTED_INTAKE_LANGUAGES.map((lang) => {
              const active = language === lang;
              const isBeta = BETA_LANGUAGES.has(lang);
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  aria-pressed={active}
                  title={
                    isBeta
                      ? `${LANG_DISPLAY[lang]} (beta voice support)`
                      : LANG_DISPLAY[lang]
                  }
                  className={`min-h-[36px] rounded-[4px] px-2.5 py-1 text-xs font-semibold ${
                    active
                      ? "bg-surface text-ink"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {LANG_DISPLAY[lang]}
                  {isBeta ? " (beta)" : ""}
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={handleSubmitCommand}
          className="flex flex-col sm:flex-row sm:items-stretch gap-3"
        >
          <div className="flex items-center gap-3 flex-1 min-w-0 rounded-[6px] border border-line-strong bg-surface px-2 py-1.5">
            <button
              type="button"
              disabled={parsing}
              onClick={recording ? stopRecording : startRecording}
              aria-label={
                recording
                  ? "Stop voice recording"
                  : "Record Pidgin or English voice note"
              }
              className={`inline-flex size-11 shrink-0 items-center justify-center rounded-[6px] ${
                recording
                  ? "bg-danger text-white"
                  : "bg-accent text-white hover:bg-accent-hover"
              } disabled:opacity-50`}
            >
              {recording ? (
                <Square className="size-4 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="size-4" aria-hidden="true" />
              )}
            </button>

            {recording ? (
              <div className="flex items-center gap-3 flex-1 min-w-0 px-1">
                <div
                  className="flex items-center gap-0.5 h-5 shrink-0"
                  aria-hidden="true"
                >
                  {[0, 110, 210, 70, 170, 270, 140].map((delay, i) => (
                    <span
                      key={i}
                      className="wave-bar w-0.5 h-full bg-accent"
                      style={{ animationDelay: `${delay}ms` }}
                    />
                  ))}
                </div>
                <p className="text-sm font-semibold text-ink truncate">
                  {liveTranscript
                    ? `“${liveTranscript}”`
                    : `Listening in ${LANG_DISPLAY[language]}. Tap stop when finished.`}
                </p>
              </div>
            ) : (
              <input
                id="order-intake-input"
                ref={inputRef}
                type="text"
                value={commandText}
                onChange={(e) => setCommandText(e.target.value)}
                placeholder="Emeka collect 4 bags rice 280k, pay 150k, bal 130k due Friday"
                className="flex-1 min-w-0 min-h-[44px] bg-transparent px-1 text-base text-ink placeholder:text-ink-muted"
              />
            )}
          </div>

          <button
            type="submit"
            disabled={parsing || recording || !commandText.trim()}
            className="inline-flex min-h-[44px] min-w-[126px] items-center justify-center gap-2 rounded-[6px] bg-surface-ink px-5 py-2.5 text-sm font-semibold text-on-ink hover:bg-ink-muted disabled:opacity-45 shrink-0"
          >
            <span>{parsing ? "Parsing…" : "Parse order"}</span>
            {!parsing && (
              <CornerDownLeft className="size-4" aria-hidden="true" />
            )}
          </button>
        </form>

        {/* Demo Scenario Triggers */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-semibold text-ink-muted mr-1">
            Load sample order:
          </span>
          {DEMO_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={parsing || recording}
              onClick={() => {
                setCommandText(sample.transcript);
                setLanguage(sample.language);
                onRunSample(sample.id);
              }}
              className="min-h-[44px] rounded-[6px] border border-line bg-bg px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-45"
            >
              {sample.label}
            </button>
          ))}
        </div>

        {micError && (
          <p
            role="alert"
            className="rounded-[6px] bg-danger-soft px-4 py-3 text-sm font-semibold text-danger"
          >
            {micError}
          </p>
        )}
      </div>

      {/* Inline Human-in-the-Loop Confirmation Workbench */}
      {draft && (
        <div className="bg-surface-muted p-6 grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left 7 cols: Editable Confirmation Form */}
          <div className="xl:col-span-7 rounded-[8px] bg-surface p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <ShieldCheck
                  className="size-5 text-accent shrink-0"
                  aria-hidden="true"
                />
                <h3 className="font-display text-lg font-bold text-ink">
                  Confirm parsed entry
                </h3>
                <span className="text-xs text-ink-muted">
                  ({engine === "gemini" ? "Gemini 2.5 Flash" : "Pidgin Naira parser"})
                </span>
              </div>
              <button
                type="button"
                onClick={onDiscard}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] px-3 text-xs font-semibold text-ink-muted hover:bg-bg hover:text-ink"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>Discard draft</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="draft-customer-name"
                  className="block text-xs font-semibold text-ink-muted mb-1.5"
                >
                  Customer name
                </label>
                <input
                  id="draft-customer-name"
                  type="text"
                  autoComplete="name"
                  value={draft.customerName}
                  onChange={(e) =>
                    onChangeDraft({ ...draft, customerName: e.target.value })
                  }
                  className="w-full min-h-[44px] rounded-[6px] border border-line-strong bg-surface px-3 py-2 text-sm font-semibold text-ink"
                />
              </div>
              <div>
                <label
                  htmlFor="draft-customer-phone"
                  className="block text-xs font-semibold text-ink-muted mb-1.5"
                >
                  WhatsApp phone
                </label>
                <input
                  id="draft-customer-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={draft.customerPhone ?? ""}
                  placeholder="0803 000 0000"
                  onChange={(e) =>
                    onChangeDraft({ ...draft, customerPhone: e.target.value })
                  }
                  className="w-full min-h-[44px] rounded-[6px] border border-line-strong bg-surface px-3 py-2 text-sm text-ink tabular-nums"
                />
              </div>
            </div>

            {/* Parsed Line Items */}
            <div className="rounded-[6px] border border-line overflow-hidden">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-bg text-xs font-semibold text-ink-muted border-b border-line">
                    <th className="py-2.5 px-4">Item</th>
                    <th className="py-2.5 px-4 text-right">Qty and price</th>
                    <th className="py-2.5 px-4 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {draft.items.map((item, idx) => (
                    <tr key={`${item.name}-${idx}`}>
                      <td className="py-2.5 px-4 font-semibold text-ink">
                        {item.name}
                      </td>
                      <td className="py-2.5 px-4 text-right text-xs text-ink-muted tabular-nums">
                        {item.quantity} × {formatNaira(item.unitPrice)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-ink tabular-nums">
                        {formatNaira(item.quantity * item.unitPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Editable Totals */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="draft-total-amount"
                  className="block text-xs font-semibold text-ink-muted mb-1.5"
                >
                  Order total (₦)
                </label>
                <input
                  id="draft-total-amount"
                  type="number"
                  inputMode="numeric"
                  min={100}
                  value={draft.totalAmount}
                  onChange={(e) =>
                    updateAmounts(
                      Number(e.target.value || 0),
                      draft.amountPaidNow,
                    )
                  }
                  className="w-full min-h-[44px] rounded-[6px] border border-line-strong bg-surface px-3 py-2 text-base font-semibold text-ink tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="draft-paid-now"
                  className="block text-xs font-semibold text-ink-muted mb-1.5"
                >
                  Paid now (₦)
                </label>
                <input
                  id="draft-paid-now"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={draft.totalAmount}
                  value={draft.amountPaidNow}
                  onChange={(e) =>
                    updateAmounts(
                      draft.totalAmount,
                      Number(e.target.value || 0),
                    )
                  }
                  className="w-full min-h-[44px] rounded-[6px] border border-line-strong bg-surface px-3 py-2 text-base font-semibold text-accent tabular-nums"
                />
              </div>
              <div className="rounded-[6px] bg-info-soft px-3.5 py-2.5 flex flex-col justify-center">
                <span className="text-xs font-semibold text-info">
                  Balance due
                </span>
                <p className="mt-0.5 text-base font-semibold text-ink tabular-nums">
                  {formatNaira(draft.balanceDue)}
                </p>
              </div>
            </div>

            {/* Conversational Fix */}
            <div className="rounded-[6px] bg-bg p-3.5 space-y-3">
              <label
                htmlFor="draft-correction-input"
                className="block text-xs font-semibold text-ink-muted"
              >
                Fix a mistake in plain speech
              </label>
              <form
                onSubmit={handleCorrectionSubmit}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  id="draft-correction-input"
                  type="text"
                  value={correctionText}
                  onChange={(e) => setCorrectionText(e.target.value)}
                  placeholder="No, it was 3 bags, not 4"
                  className="flex-1 min-h-[44px] rounded-[6px] border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-muted"
                />
                <button
                  type="submit"
                  disabled={correcting || !correctionText.trim()}
                  className="min-h-[44px] min-w-[110px] rounded-[6px] border border-line-strong bg-surface px-4 text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-45"
                >
                  {correcting ? "Updating…" : "Apply fix"}
                </button>
              </form>
              <div className="flex flex-wrap gap-2">
                {QUICK_CORRECTIONS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={correcting}
                    onClick={() => onApplyCorrection(chip)}
                    className="min-h-[36px] rounded-[4px] bg-surface border border-line px-2.5 py-1 text-xs text-ink-muted hover:text-ink hover:border-line-strong"
                  >
                    “{chip}”
                  </button>
                ))}
              </div>
            </div>

            {/* Payment Method + Primary Confirm Action */}
            <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label
                    htmlFor="draft-payment-method"
                    className="block text-xs font-semibold text-ink-muted mb-1"
                  >
                    Payment method
                  </label>
                  <select
                    id="draft-payment-method"
                    value={draft.paymentMethod}
                    onChange={(e) =>
                      onChangeDraft({
                        ...draft,
                        paymentMethod: e.target
                          .value as ParsedIntake["paymentMethod"],
                      })
                    }
                    className="min-h-[44px] rounded-[6px] border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-ink"
                  >
                    <option value="transfer">
                      Bank transfer (hold till webhook)
                    </option>
                    <option value="paystack">Paystack payment link</option>
                    <option value="credit">Credit balance</option>
                    <option value="cash">Cash in hand</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="draft-due-date"
                    className="block text-xs font-semibold text-ink-muted mb-1"
                  >
                    Due date
                  </label>
                  <input
                    id="draft-due-date"
                    type="text"
                    value={draft.dueDateLabel ?? ""}
                    onChange={(e) =>
                      onChangeDraft({ ...draft, dueDateLabel: e.target.value })
                    }
                    className="w-32 min-h-[44px] rounded-[6px] border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-ink"
                    placeholder="Friday"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={committing || correcting}
                onClick={onCommit}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
              >
                <CheckCircle2 className="size-4" aria-hidden="true" />
                <span>
                  {committing
                    ? "Issuing receipt…"
                    : "Confirm and issue QR receipt"}
                </span>
                {!committing && (
                  <ArrowRight className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Right 5 cols: Risk Guardrail + Sequential Pipeline Log */}
          <div className="xl:col-span-5 space-y-4">
            {risk && (
              <div
                className={`rounded-[8px] p-5 space-y-2 ${
                  risk.level === "high"
                    ? "bg-danger-soft text-danger"
                    : risk.level === "medium"
                      ? "bg-info-soft text-info"
                      : "bg-accent-soft text-accent"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                    {risk.level === "high" ? (
                      <ShieldAlert
                        className="size-4 text-danger"
                        aria-hidden="true"
                      />
                    ) : risk.level === "medium" ? (
                      <AlertTriangle
                        className="size-4 text-info"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2
                        className="size-4 text-accent"
                        aria-hidden="true"
                      />
                    )}
                    Trust score {risk.trustScore}/100
                  </span>
                  <span
                    className={`rounded-[4px] px-2.5 py-0.5 text-xs font-semibold text-white ${
                      risk.level === "high"
                        ? "bg-danger"
                        : risk.level === "medium"
                          ? "bg-info"
                          : "bg-accent"
                    }`}
                  >
                    {risk.level === "high"
                      ? "High risk"
                      : risk.level === "medium"
                        ? "Medium risk"
                        : "Low risk"}
                  </span>
                </div>
                <p className="text-sm font-semibold text-ink leading-snug text-pretty">
                  {risk.headline}
                </p>
                <p className="text-xs text-ink-muted leading-relaxed">
                  {risk.recommendedAction}
                </p>
              </div>
            )}

            <div className="rounded-[8px] bg-surface p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <ListChecks
                  className="size-4 text-ink-muted"
                  aria-hidden="true"
                />
                <span>Pipeline execution log</span>
              </div>
              <ol className="space-y-3">
                {trace.map((step, i) => (
                  <li
                    key={step.agent}
                    className="rounded-[6px] bg-bg p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink">
                        {i + 1}. {step.label}
                      </span>
                      <span className="text-xs text-ink-muted tabular-nums">
                        {step.durationMs > 0
                          ? `${step.durationMs}ms`
                          : "Waiting"}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted leading-relaxed">
                      {step.summary}
                    </p>
                    {step.details.length > 0 && (
                      <p className="text-xs text-ink-muted line-clamp-2 pt-0.5">
                        {step.details[0]}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
