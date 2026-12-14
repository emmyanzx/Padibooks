import { NextResponse, type NextRequest } from "next/server";
import { runIntakePipeline } from "@/lib/ai/intake";
import { DEMO_SAMPLES } from "@/lib/samples";
import {
  IntakeSourceSchema,
  SUPPORTED_INTAKE_LANGUAGES,
  type SupportedLanguage,
} from "@/lib/schemas";
import { ledgerStore } from "@/lib/store";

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
    const contentType = request.headers.get("content-type") ?? "";
    const history = await ledgerStore.listTransactions();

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
            { error: "Audio clip must be under 10MB." },
            { status: 400 },
          );
        }
        const arrayBuf = await audioFile.arrayBuffer();
        audioBase64 = Buffer.from(arrayBuf).toString("base64");
        audioMimeType = audioFile.type || "audio/webm";
      }

      if (!audioBase64 && !text) {
        return NextResponse.json(
          { error: "Provide a voice recording or a text transcript to parse." },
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

      return NextResponse.json(result);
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
        return NextResponse.json({ error: "Unknown demo sample." }, { status: 404 });
      }
      text = sample.transcript;
      language = sample.language;
      source = sample.source;
    }

    if (!text) {
      return NextResponse.json(
        { error: "Paste a WhatsApp order, speak a voice note, or pick a sample." },
        { status: 400 },
      );
    }

    const result = await runIntakePipeline({
      text,
      language,
      source,
      history,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to parse intake.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
