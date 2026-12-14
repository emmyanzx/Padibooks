import { NextResponse, type NextRequest } from "next/server";
import { getPaystackSecret, signPaystackPayload, verifyPaystackSignature } from "@/lib/paystack";
import { ledgerStore } from "@/lib/store";

export const runtime = "nodejs";

/**
 * Clearly labeled Demo / Judge Settlement Simulator.
 * Signs a real Paystack `charge.success` JSON payload using HMAC-SHA512 and runs it
 * through the exact same timing-safe signature verification and idempotent settlement logic.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      reference?: string;
      amountNaira?: number;
      tamperTest?: boolean;
    };

    const reference = body.reference?.trim();
    if (!reference) {
      return NextResponse.json({ error: "reference is required." }, { status: 400 });
    }

    const tx = await ledgerStore.getTransactionByRef(reference);
    if (!tx) {
      return NextResponse.json({ error: "Transaction reference not found." }, { status: 404 });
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
        amount: settleAmount * 100, // kobo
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
            "Blocked! Tampered or unsigned alert failed HMAC-SHA512 check — goods remain locked.",
        },
        { status: 401 },
      );
    }

    const settled = await ledgerStore.settleByReference({
      reference: tx.reference,
      amountNaira: settleAmount,
      signaturePrefix: signature.slice(0, 12),
      idempotencyKey: `${tx.reference}:${settleAmount * 100}`,
    });

    const [metrics, customers] = await Promise.all([
      ledgerStore.getMetrics(),
      ledgerStore.listCustomerProfiles(),
    ]);

    return NextResponse.json({
      signatureVerified: true,
      signaturePrefix: signature.slice(0, 12),
      alreadySettled: settled.alreadySettled,
      transaction: settled.transaction,
      metrics,
      customers,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook simulation failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
