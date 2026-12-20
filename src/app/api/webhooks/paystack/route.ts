import { NextResponse, type NextRequest } from "next/server";
import { getPaystackSecret, verifyPaystackSignature } from "@/lib/paystack";
import { PaystackWebhookPayloadSchema } from "@/lib/schemas";
import { settleTransactionGlobally } from "@/lib/store";

export const runtime = "nodejs";

/**
 * POST /api/webhooks/paystack
 * Verifies Paystack's HMAC-SHA512 `x-paystack-signature` header in constant time,
 * enforces idempotent settlement, and marks the matching book entry as paid.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");
  const { secret } = getPaystackSecret();

  if (!verifyPaystackSignature(rawBody, signature, secret)) {
    return NextResponse.json(
      {
        error: "invalid_signature",
        message: "Rejected unsigned or tampered webhook payload.",
      },
      { status: 401 },
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = PaystackWebhookPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_payload", details: parsed.error.issues },
      { status: 400 },
    );
  }

  const { event, data } = parsed.data;
  if (event !== "charge.success" || data.status !== "success") {
    return NextResponse.json({ received: true, ignored: true });
  }

  const amountNaira = Math.round(data.amount / 100);
  const result = await settleTransactionGlobally({
    reference: data.reference,
    amountNaira,
    signaturePrefix: (signature ?? "").slice(0, 12),
    idempotencyKey: `${data.reference}:${data.amount}`,
    settledAtIso: data.paid_at ?? new Date().toISOString(),
  });

  if (!result.found) {
    return NextResponse.json(
      { error: "reference_not_found", reference: data.reference },
      { status: 404 },
    );
  }

  return NextResponse.json({
    received: true,
    alreadySettled: result.alreadySettled,
    transaction: result.transaction,
  });
}
