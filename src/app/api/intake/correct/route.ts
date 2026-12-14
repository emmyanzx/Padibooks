import { NextResponse, type NextRequest } from "next/server";
import { applyDraftCorrection } from "@/lib/ai/intake";
import { CorrectionRequestSchema } from "@/lib/schemas";
import { ledgerStore } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const raw = await request.json();
    const parsed = CorrectionRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid correction request." },
        { status: 400 },
      );
    }

    const history = await ledgerStore.listTransactions();
    const result = await applyDraftCorrection({
      draft: parsed.data.draft,
      instruction: parsed.data.instruction,
      history,
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not apply correction.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
