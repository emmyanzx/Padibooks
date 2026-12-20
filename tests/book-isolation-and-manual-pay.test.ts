import { describe, expect, it } from "vitest";
import { findTransactionGlobally, getBookStore } from "@/lib/store";
import type { TransactionRecord } from "@/lib/schemas";

function makeRecord(reference: string, customerName: string, total = 50_000): TransactionRecord {
  const now = new Date().toISOString();
  return {
    id: `tx_${reference}`,
    reference,
    customerName,
    customerPhone: "08031234567",
    items: [{ name: "Bag of rice", quantity: 1, unitPrice: total }],
    totalAmount: total,
    amountPaidVerified: 0,
    amountClaimedUnverified: 0,
    balanceDue: total,
    status: "awaiting_settlement",
    dueDateLabel: "Friday",
    dueAtIso: null,
    createdAtIso: now,
    settledAtIso: null,
    daysLate: 0,
    source: "voice",
    detectedLanguage: "pidgin",
    rawTranscript: `${customerName} carry 1 bag of rice ${total}`,
    paystackAuthorizationUrl: null,
    paystackMode: "demo_hmac",
    webhookVerifiedAtIso: null,
    webhookSignaturePrefix: null,
    settlementChannel: null,
    riskSnapshot: {
      level: "low",
      trustScore: 70,
      onTimeRatePercent: null,
      averageDaysLate: 0,
      existingUnpaidBalance: 0,
      projectedExposure: total,
      priorOrderCount: 0,
      headline: "New customer",
      reasons: [],
      recommendedAction: "Send reminder",
    },
  };
}

describe("Private per-browser books and manual payments", () => {
  it("isolates two personal books and starts personal books empty", async () => {
    const bookA = getBookStore("book:test-user-a", { seedIfEmpty: false });
    const bookB = getBookStore("book:test-user-b", { seedIfEmpty: false });

    expect(await bookA.listTransactions()).toHaveLength(0);
    expect(await bookB.listTransactions()).toHaveLength(0);

    await bookA.createTransaction(makeRecord("PB-ISO-A1", "Mama Chinedu", 40_000));

    expect(await bookA.listTransactions()).toHaveLength(1);
    expect(await bookB.listTransactions()).toHaveLength(0);

    // Public receipt lookup still finds bookA's transaction by reference
    const found = await findTransactionGlobally("PB-ISO-A1");
    expect(found?.customerName).toBe("Mama Chinedu");
  });

  it("records manual cash/transfer payments cleanly and updates balance", async () => {
    const book = getBookStore("book:test-manual-pay", { seedIfEmpty: false });
    await book.createTransaction(makeRecord("PB-MAN-1", "Emeka Obi", 60_000));

    const part = await book.recordManualPayment({
      reference: "PB-MAN-1",
      amountNaira: 25_000,
      method: "cash",
    });
    expect(part.found).toBe(true);
    expect(part.transaction?.balanceDue).toBe(35_000);
    expect(part.transaction?.status).toBe("partial_credit");
    expect(part.transaction?.settlementChannel).toBe("merchant_manual");

    const full = await book.recordManualPayment({
      reference: "PB-MAN-1",
      amountNaira: 35_000,
      method: "bank_transfer",
    });
    expect(full.transaction?.balanceDue).toBe(0);
    expect(full.transaction?.status).toBe("cleared_to_dispatch");
  });
});
