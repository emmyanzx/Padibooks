import { NextResponse, type NextRequest } from "next/server";
import { attachBookCookie, resolveRequestBook } from "@/lib/book-session";
import { ManualPaymentSchema } from "@/lib/schemas";
import { getBookStore } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ reference: string }> },
) {
  try {
    const { reference } = await context.params;
    const { bookId, mode, bookKey, isNewCookie } = resolveRequestBook(request);
    const store = getBookStore(bookKey, { seedIfEmpty: mode === "sample" });

    const raw = await request.json();
    const parsed = ManualPaymentSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Enter a valid amount." },
        { status: 400 },
      );
    }

    const result = await store.recordManualPayment({
      reference: decodeURIComponent(reference),
      amountNaira: parsed.data.amountNaira,
      method: parsed.data.method,
    });

    if (!result.found) {
      return NextResponse.json(
        { error: "We could not find that sale in your book." },
        { status: 404 },
      );
    }

    const [metrics, customers] = await Promise.all([
      store.getMetrics(),
      store.listCustomerProfiles(),
    ]);

    const res = NextResponse.json({
      alreadySettled: result.alreadySettled,
      transaction: result.transaction,
      metrics,
      customers,
    });
    return isNewCookie ? attachBookCookie(res, bookId) : res;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not record payment.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
