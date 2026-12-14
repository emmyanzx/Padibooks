import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { initializePaystackCheckout } from "@/lib/paystack";
import { evaluateCreditRisk } from "@/lib/risk-engine";
import { CommitTransactionSchema, type TransactionRecord } from "@/lib/schemas";
import { generateReference, ledgerStore } from "@/lib/store";

export const runtime = "nodejs";

function resolveBaseUrl(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const proto = request.headers.get("x-forwarded-proto") ?? "http";
  const host = request.headers.get("host") ?? "localhost:3000";
  return `${proto}://${host}`;
}

export async function GET() {
  const [transactions, customers, metrics] = await Promise.all([
    ledgerStore.listTransactions(),
    ledgerStore.listCustomerProfiles(),
    ledgerStore.getMetrics(),
  ]);
  return NextResponse.json({
    transactions,
    customers,
    metrics,
  });
}

export async function POST(request: NextRequest) {
  try {
    const raw = await request.json();
    const parsed = CommitTransactionSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid transaction payload." },
        { status: 400 },
      );
    }

    const { draft, source, customerEmail } = parsed.data;
    const history = await ledgerStore.listTransactions();
    const risk = evaluateCreditRisk(
      draft.customerName,
      draft.balanceDue,
      history,
      draft.paymentMethod,
    );

    const reference = generateReference(draft.customerName);
    const baseUrl = resolveBaseUrl(request);
    const verifyUrl = `${baseUrl}/verify/${encodeURIComponent(reference)}`;

    // Amount that still needs Paystack-verified settlement:
    // - Cash paid immediately is counted as verified cash in hand.
    // - Bank transfers / Paystack claims stay unverified until signed webhook arrives!
    const isCashImmediate = draft.paymentMethod === "cash";
    const amountPaidVerified = isCashImmediate ? draft.amountPaidNow : 0;
    const amountClaimedUnverified = isCashImmediate ? 0 : draft.amountPaidNow;
    const settlementTarget = Math.max(0, draft.totalAmount - amountPaidVerified);

    const checkout = await initializePaystackCheckout({
      reference,
      amountNaira: settlementTarget,
      email: customerEmail ?? "merchant-demo@padibooks.ng",
      callbackUrl: verifyUrl,
      metadata: {
        customerName: draft.customerName,
        reference,
        items: draft.items,
      },
    });

    const nowIso = new Date().toISOString();
    const status =
      settlementTarget === 0
        ? "cleared_to_dispatch"
        : draft.balanceDue > 0 && draft.amountPaidNow > 0
          ? "partial_credit"
          : "awaiting_settlement";

    const record: TransactionRecord = {
      id: `tx_${crypto.randomBytes(6).toString("hex")}`,
      reference,
      customerName: draft.customerName,
      customerPhone: draft.customerPhone || "",
      items: draft.items,
      totalAmount: draft.totalAmount,
      amountPaidVerified,
      amountClaimedUnverified,
      balanceDue: settlementTarget,
      status,
      dueDateLabel: draft.dueDateLabel || (settlementTarget > 0 ? "Before dispatch" : "Paid"),
      dueAtIso: null,
      createdAtIso: nowIso,
      settledAtIso: status === "cleared_to_dispatch" ? nowIso : null,
      daysLate: 0,
      source,
      detectedLanguage: draft.detectedLanguage,
      rawTranscript: draft.rawTranscript,
      paystackAuthorizationUrl: checkout.authorizationUrl,
      paystackMode: checkout.mode,
      webhookVerifiedAtIso: null,
      webhookSignaturePrefix: null,
      riskSnapshot: risk,
    };

    const created = await ledgerStore.createTransaction(record);
    const [metrics, customers] = await Promise.all([
      ledgerStore.getMetrics(),
      ledgerStore.listCustomerProfiles(),
    ]);
    return NextResponse.json(
      {
        transaction: created,
        verifyUrl,
        metrics,
        customers,
      },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save transaction.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
