import { NextResponse, type NextRequest } from "next/server";
import { applyDraftCorrection } from "@/lib/ai/intake";
import { attachBookCookie, resolveRequestBook } from "@/lib/book-session";
import { CorrectionRequestSchema } from "@/lib/schemas";
import { getBookStore } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { bookId, mode, bookKey, isNewCookie } = resolveRequestBook(request);
    const store = getBookStore(bookKey, { seedIfEmpty: mode === "sample" });
    const raw = await request.json();
    const parsed = CorrectionRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Tell PadiBooks what to fix." },
        { status: 400 },
      );
    }

    const history = await store.listTransactions();
    const result = await applyDraftCorrection({
      draft: parsed.data.draft,
      instruction: parsed.data.instruction,
      history,
    });

    const res = NextResponse.json(result);
    return isNewCookie ? attachBookCookie(res, bookId) : res;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not apply that change.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
