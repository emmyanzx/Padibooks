import { NextResponse, type NextRequest } from "next/server";
import { attachBookCookie, resolveRequestBook } from "@/lib/book-session";
import { getPaystackSecret, signPaystackPayload, verifyPaystackSignature } from "@/lib/paystack";
import { getBookStore } from "@/lib/store";

export const runtime = "nodejs";

/**
 * Sample-shop payment confirmation simulator.
 * Runs only in Sample shop mode so real trader books never expose demo buttons.
 */
export async function POST(request: NextRequest) {
  try {
    const { bookId, mode, bookKey, isNewCookie } = resolveRequestBook(request);
    if (mode !== "sample" && process.env.NODE_ENV !== "test") {
      return NextResponse.json(
        { error: "Demo payment tests are only available inside the Sample shop." },
        { status: 403 },
      );
    }

    const store = getBookStore(bookKey, { seedIfEmpty: true });
    const body = (await request.json()) as {
      reference?: string;
      amountNaira?: number;
      tamperTest?: boolean;
    };

    const reference = body.reference?.trim();
    if (!reference) {
      return NextResponse.json({ error: "Reference is required." }, { status: 400 });
    }

    const tx = await store.getTransactionByRef(reference);
    if (!tx) {
      return NextResponse.json({ error: "Sale reference not found." }, { status: 404 });
    }

    const settleAmount =
      typeof body.amountNaira === "number" && body.amountNaira > 0
        ? Math.round(body.amountNaira)
        : Math.max(tx.balanceDue, tx.amountClaimedUnverified);

    if (settleAmount <= 0) {
      return NextResponse.json({
        alreadySettled: true,
        transaction: tx,
        signatureVerified: true,
      });
    }

    const { secret } = getPaystackSecret();
    const webhookPayload = JSON.stringify({
      event: "charge.success",
      data: {
        reference: tx.reference,
        amount: settleAmount * 100,
        status: "success",
        currency: "NGN",
        paid_at: new Date().toISOString(),
      },
    });

    const signature = body.tamperTest
      ? "000000000000_fake_spoofed_alert_signature"
      : signPaystackPayload(webhookPayload, secret);

    const verified = verifyPaystackSignature(webhookPayload, signature, secret);
    if (!verified) {
      return NextResponse.json(
        {
          error: "invalid_signature",
          signatureVerified: false,
          message:
            "Fake alert blocked. Paystack did not confirm this payment, so the balance stays unpaid.",
        },
        { status: 401 },
      );
    }

    const settled = await store.settleByReference({
      reference: tx.reference,
      amountNaira: settleAmount,
      signaturePrefix: signature.slice(0, 12),
      idempotencyKey: `${tx.reference}:${settleAmount * 100}`,
    });

    const [metrics, customers] = await Promise.all([
      store.getMetrics(),
      store.listCustomerProfiles(),
    ]);

    const res = NextResponse.json({
      signatureVerified: true,
      signaturePrefix: signature.slice(0, 12),
      alreadySettled: settled.alreadySettled,
      transaction: settled.transaction,
      metrics,
      customers,
    });
    return isNewCookie ? attachBookCookie(res, bookId) : res;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not run payment test.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
