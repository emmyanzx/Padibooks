import { NextResponse, type NextRequest } from "next/server";
import { runIntakePipeline } from "@/lib/ai/intake";
import { attachBookCookie, resolveRequestBook } from "@/lib/book-session";
import { DEMO_SAMPLES } from "@/lib/samples";
import {
  IntakeSourceSchema,
  SUPPORTED_INTAKE_LANGUAGES,
  type SupportedLanguage,
} from "@/lib/schemas";
import { getBookStore } from "@/lib/store";

export const runtime = "nodejs";

function normalizeLanguage(value: unknown): SupportedLanguage {
  if (
    typeof value === "string" &&
    (SUPPORTED_INTAKE_LANGUAGES as readonly string[]).includes(value)
  ) {
    return value as SupportedLanguage;
  }
  return "pidgin";
}

export async function POST(request: NextRequest) {
  try {
    const { bookId, mode, bookKey, isNewCookie } = resolveRequestBook(request);
    const store = getBookStore(bookKey, { seedIfEmpty: mode === "sample" });
    const contentType = request.headers.get("content-type") ?? "";
    const history = await store.listTransactions();

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const audioFile = formData.get("audio");
      const text = String(formData.get("text") ?? "").trim();
      const language = normalizeLanguage(formData.get("language"));
      const source = IntakeSourceSchema.catch("voice").parse(formData.get("source"));

      let audioBase64: string | undefined;
      let audioMimeType: string | undefined;
      if (audioFile instanceof Blob && audioFile.size > 0) {
        if (audioFile.size > 10 * 1024 * 1024) {
          return NextResponse.json(
            { error: "Voice note is too long. Please keep it under 10MB." },
            { status: 400 },
          );
        }
        const arrayBuf = await audioFile.arrayBuffer();
        audioBase64 = Buffer.from(arrayBuf).toString("base64");
        audioMimeType = audioFile.type || "audio/webm";
      }

      if (!audioBase64 && !text) {
        return NextResponse.json(
          { error: "Record a voice note or paste a WhatsApp message first." },
          { status: 400 },
        );
      }

      const result = await runIntakePipeline({
        text: text || undefined,
        audioBase64,
        audioMimeType,
        language,
        source,
        history,
      });

      const res = NextResponse.json(result);
      return isNewCookie ? attachBookCookie(res, bookId) : res;
    }

    const body = (await request.json()) as {
      text?: string;
      sampleId?: string;
      language?: string;
      source?: string;
    };

    let text = body.text?.trim() ?? "";
    let language = normalizeLanguage(body.language);
    let source = IntakeSourceSchema.catch("whatsapp").parse(body.source);

    if (body.sampleId) {
      const sample = DEMO_SAMPLES.find((s) => s.id === body.sampleId);
      if (!sample) {
        return NextResponse.json({ error: "Sample not found." }, { status: 404 });
      }
      text = sample.transcript;
      language = sample.language;
      source = sample.source;
    }

    if (!text) {
      return NextResponse.json(
        { error: "Say who bought from you, or paste a WhatsApp message." },
        { status: 400 },
      );
    }

    const result = await runIntakePipeline({
      text,
      language,
      source,
      history,
    });
    const res = NextResponse.json(result);
    return isNewCookie ? attachBookCookie(res, bookId) : res;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read that sale.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
