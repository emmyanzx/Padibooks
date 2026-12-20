"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Loader2,
  Mic,
  Square,
  X,
} from "lucide-react";
import { formatNaira } from "@/lib/naira";
import { describeDraftHistoryFact } from "@/lib/plain-labels";
import { DEMO_SAMPLES } from "@/lib/samples";
import {
  BETA_LANGUAGES,
  type IntakeSource,
  type ParsedIntake,
  type RiskAssessment,
  type SupportedLanguage,
} from "@/lib/schemas";

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const LANGUAGE_CHOICES: { id: SupportedLanguage; label: string }[] = [
  { id: "pidgin", label: "Pidgin" },
  { id: "english", label: "English" },
  { id: "igbo", label: "Igbo" },
  { id: "yoruba", label: "Yoruba" },
  { id: "hausa", label: "Hausa" },
];

interface BookIntakeCardProps {
  isSample: boolean;
  draft: ParsedIntake | null;
  risk: RiskAssessment | null;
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
}

export function BookIntakeCard({
  isSample,
  draft,
  risk,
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
}: BookIntakeCardProps) {
  const [textInput, setTextInput] = useState("");
  const [language, setLanguage] = useState<SupportedLanguage>("pidgin");
  const [correctionText, setCorrectionText] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRef = useRef<BrowserSpeechRecognition | null>(null);
  const liveTranscriptRef = useRef("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      speechRef.current?.stop();
    };
  }, []);

  async function startRecording() {
    setMicError(null);
    liveTranscriptRef.current = "";

    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicError(
        "Your browser cannot open the mic here. Type or paste the order in the box below instead.",
      );
      return;
    }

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
        const hint = liveTranscriptRef.current.trim();
        if (hint) setTextInput(hint);
        if (blob.size > 0 || hint) {
          await onParseAudio({ blob, transcriptHint: hint, language });
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);

      const win = window as unknown as {
        SpeechRecognition?: SpeechRecognitionCtor;
        webkitSpeechRecognition?: SpeechRecognitionCtor;
      };
      const RecognitionCtor =
        win.SpeechRecognition ?? win.webkitSpeechRecognition;
      if (RecognitionCtor) {
        try {
          const rec = new RecognitionCtor();
          rec.lang = "en-NG";
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (event) => {
            let full = "";
            for (let i = 0; i < event.results.length; i += 1) {
              full += `${event.results[i][0].transcript} `;
            }
            liveTranscriptRef.current = full.trim();
          };
          rec.onerror = () => {
            // Audio blob still goes to the server
          };
          rec.start();
          speechRef.current = rec;
        } catch {
          // Ignore speech recognition fallback failures
        }
      }
    } catch {
      setMicError(
        "Mic permission was blocked. Allow the mic in your browser, or type the sale below.",
      );
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      speechRef.current?.stop();
    } catch {
      // ignore
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  }

  async function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned || parsing) return;
    await onParseText({ text: cleaned, language, source: "whatsapp" });
  }

  async function handleFixSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = correctionText.trim();
    if (!cleaned || correcting) return;
    await onApplyCorrection(cleaned);
    setCorrectionText("");
  }

  function updateAmounts(nextTotal: number, nextPaid: number) {
    if (!draft) return;
    const safeTotal = Math.max(100, Math.round(nextTotal || 0));
    const safePaid = Math.min(safeTotal, Math.max(0, Math.round(nextPaid || 0)));
    onChangeDraft({
      ...draft,
      totalAmount: safeTotal,
      amountPaidNow: safePaid,
      balanceDue: safeTotal - safePaid,
    });
  }

  const historyFact =
    draft && risk ? describeDraftHistoryFact(draft.customerName, risk) : null;

  return (
    <section className="rounded-[12px] bg-surface border border-line p-5 sm:p-6 space-y-5">
      <div className="space-y-1">
        <h2 className="font-display text-xl font-bold text-ink">
          Record a sale or credit
        </h2>
        <p className="text-sm text-ink-muted">
          Speak in your language, or paste a WhatsApp order. You check everything
          before it enters your book.
        </p>
      </div>

      {/* Big one-handed Voice button */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          disabled={parsing}
          className={`min-h-[54px] px-5 rounded-[10px] font-semibold text-base inline-flex items-center justify-center gap-2.5 flex-1 ${
            recording
              ? "bg-danger text-on-ink"
              : "bg-accent text-on-ink hover:bg-accent-hover"
          } disabled:opacity-60`}
        >
          {recording ? (
            <>
              <Square className="size-4 fill-current" aria-hidden="true" />
              <span className="tabular-nums">
                Stop recording ({recordSeconds}s)
              </span>
            </>
          ) : parsing ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              <span>Reading your sale…</span>
            </>
          ) : (
            <>
              <Mic className="size-5" aria-hidden="true" />
              <span>Tap to speak a sale</span>
            </>
          )}
        </button>

        <div className="flex items-center gap-2">
          <label
            htmlFor="intake-language"
            className="text-xs font-semibold text-ink-muted shrink-0"
          >
            Language
          </label>
          <select
            id="intake-language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            className="min-h-[48px] rounded-[8px] border border-line bg-bg px-3 text-sm font-semibold text-ink"
          >
            {LANGUAGE_CHOICES.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
                {BETA_LANGUAGES.has(opt.id) ? " (Beta)" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      {micError && (
        <p role="alert" className="text-sm text-danger font-medium">
          {micError}
        </p>
      )}

      {/* Paste or type box */}
      <form onSubmit={handleTextSubmit} className="space-y-2.5">
        <label
          htmlFor="intake-text"
          className="block text-sm font-semibold text-ink"
        >
          Or type / paste a WhatsApp order
        </label>
        <textarea
          id="intake-text"
          rows={2}
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder="Example: Mama Ngozi carry 2 bags of rice for 150k, she pay 50k cash, balance 100k Friday"
          className="w-full rounded-[8px] border border-line bg-bg px-3.5 py-3 text-base text-ink placeholder:text-ink-muted/80"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="submit"
            disabled={parsing || !textInput.trim()}
            className="min-h-[44px] px-4 rounded-[8px] bg-surface-ink text-sm font-semibold text-on-ink hover:opacity-90 disabled:opacity-50"
          >
            {parsing ? "Reading…" : "Read this order"}
          </button>

          {isSample && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-muted">Try a practice sale:</span>
              {DEMO_SAMPLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  disabled={parsing}
                  onClick={() => onRunSample(sample.id)}
                  className="min-h-[40px] px-3 rounded-[6px] bg-bg border border-line text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-50"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </form>

      {/* Plain Review & Confirm Card */}
      {draft && (
        <div className="rounded-[10px] bg-bg border border-line-strong p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-ink">
                Check before saving
              </h3>
              <p className="text-xs text-ink-muted">
                Edit any box below if a name or amount looks off.
              </p>
            </div>
            <button
              type="button"
              onClick={onDiscard}
              aria-label="Cancel draft"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[6px] text-ink-muted hover:text-ink hover:bg-surface"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          {historyFact && (
            <div
              className={`rounded-[8px] p-3.5 text-sm ${
                historyFact.tone === "warn"
                  ? "bg-danger-soft text-danger"
                  : historyFact.tone === "good"
                    ? "bg-accent-soft text-accent"
                    : "bg-surface text-ink"
              }`}
            >
              <p className="font-semibold">{historyFact.headline}</p>
              <p className="mt-0.5 opacity-90">{historyFact.detail}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="draft-customer"
                className="block text-xs font-semibold text-ink-muted mb-1"
              >
                Customer name
              </label>
              <input
                id="draft-customer"
                type="text"
                value={draft.customerName}
                onChange={(e) =>
                  onChangeDraft({ ...draft, customerName: e.target.value })
                }
                className="w-full min-h-[44px] rounded-[6px] border border-line bg-surface px-3 text-base text-ink"
              />
            </div>

            <div>
              <label
                htmlFor="draft-phone"
                className="block text-xs font-semibold text-ink-muted mb-1"
              >
                WhatsApp phone (optional)
              </label>
              <input
                id="draft-phone"
                type="tel"
                inputMode="tel"
                value={draft.customerPhone}
                onChange={(e) =>
                  onChangeDraft({ ...draft, customerPhone: e.target.value })
                }
                placeholder="0803 000 0000"
                className="w-full min-h-[44px] rounded-[6px] border border-line bg-surface px-3 text-base text-ink"
              />
            </div>

            <div>
              <label
                htmlFor="draft-total"
                className="block text-xs font-semibold text-ink-muted mb-1"
              >
                Total sale (₦)
              </label>
              <input
                id="draft-total"
                type="number"
                inputMode="numeric"
                value={draft.totalAmount}
                onChange={(e) =>
                  updateAmounts(Number(e.target.value), draft.amountPaidNow)
                }
                className="w-full min-h-[44px] rounded-[6px] border border-line bg-surface px-3 text-base text-ink tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="draft-paid"
                className="block text-xs font-semibold text-ink-muted mb-1"
              >
                Paid now (₦)
              </label>
              <input
                id="draft-paid"
                type="number"
                inputMode="numeric"
                value={draft.amountPaidNow}
                onChange={(e) =>
                  updateAmounts(draft.totalAmount, Number(e.target.value))
                }
                className="w-full min-h-[44px] rounded-[6px] border border-line bg-surface px-3 text-base text-ink tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="draft-due"
                className="block text-xs font-semibold text-ink-muted mb-1"
              >
                When they will pay
              </label>
              <input
                id="draft-due"
                type="text"
                value={draft.dueDateLabel}
                onChange={(e) =>
                  onChangeDraft({ ...draft, dueDateLabel: e.target.value })
                }
                placeholder="Friday"
                className="w-full min-h-[44px] rounded-[6px] border border-line bg-surface px-3 text-base text-ink"
              />
            </div>

            <div>
              <label
                htmlFor="draft-method"
                className="block text-xs font-semibold text-ink-muted mb-1"
              >
                How they paid / will pay
              </label>
              <select
                id="draft-method"
                value={draft.paymentMethod}
                onChange={(e) =>
                  onChangeDraft({
                    ...draft,
                    paymentMethod: e.target.value as ParsedIntake["paymentMethod"],
                  })
                }
                className="w-full min-h-[44px] rounded-[6px] border border-line bg-surface px-3 text-base text-ink"
              >
                <option value="credit">Credit (paying later)</option>
                <option value="transfer">Bank transfer (OPay, Moniepoint, bank)</option>
                <option value="cash">Cash in hand</option>
                <option value="paystack">Online pay link (Paystack — optional)</option>
              </select>
            </div>
          </div>

          <div className="rounded-[8px] bg-surface px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-ink-muted">Items</p>
              <p className="text-sm font-semibold text-ink">
                {draft.items
                  .map((it) => `${it.quantity} × ${it.name}`)
                  .join(", ")}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs text-ink-muted">Balance owed</p>
              <p className="font-display text-lg font-bold text-danger tabular-nums">
                {formatNaira(draft.balanceDue)}
              </p>
            </div>
          </div>

          {/* Conversational fix */}
          <form onSubmit={handleFixSubmit} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={correctionText}
              onChange={(e) => setCorrectionText(e.target.value)}
              placeholder="Say a quick fix: “No, it was 3 bags, not 4”"
              aria-label="Fix something in this sale"
              className="flex-1 min-h-[44px] rounded-[6px] border border-line bg-surface px-3 text-sm text-ink"
            />
            <button
              type="submit"
              disabled={correcting || !correctionText.trim()}
              className="min-h-[44px] px-4 rounded-[6px] bg-surface border border-line-strong text-sm font-semibold text-ink hover:bg-surface-muted disabled:opacity-50"
            >
              {correcting ? "Updating…" : "Apply fix"}
            </button>
          </form>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              disabled={committing}
              onClick={onCommit}
              className="min-h-[48px] px-5 rounded-[8px] bg-accent text-base font-semibold text-on-ink hover:bg-accent-hover inline-flex items-center justify-center gap-2 flex-1 disabled:opacity-60"
            >
              {committing ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  <span>Saving…</span>
                </>
              ) : (
                <>
                  <Check className="size-4" aria-hidden="true" />
                  <span>Save to book</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onDiscard}
              className="min-h-[48px] px-4 rounded-[8px] bg-surface border border-line text-sm font-semibold text-ink-muted hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
