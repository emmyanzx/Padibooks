import { beforeEach, describe, expect, it } from "vitest";
import { signPaystackPayload, verifyPaystackSignature } from "@/lib/paystack";
import { ledgerStore } from "@/lib/store";

describe("Paystack HMAC-SHA512 Verification & Idempotent Settlement", () => {
  beforeEach(async () => {
    await ledgerStore.resetToSeed();
  });

  it("verifies valid HMAC-SHA512 signatures and rejects tampered or missing signatures", () => {
    const secret = "sk_test_super_secret_key_123456";
    const body = JSON.stringify({
      event: "charge.success",
      data: { reference: "PB-20261207-ASH1", amount: 6_050_000, status: "success" },
    });

    const validSig = signPaystackPayload(body, secret);
    expect(verifyPaystackSignature(body, validSig, secret)).toBe(true);
    expect(verifyPaystackSignature(body, "tampered_signature", secret)).toBe(false);
    expect(verifyPaystackSignature(body, null, secret)).toBe(false);
    expect(verifyPaystackSignature(`${body} `, validSig, secret)).toBe(false);
  });

  it("transitions an awaiting_settlement order to cleared_to_dispatch and stays idempotent on replay", async () => {
    const before = await ledgerStore.getTransactionByRef("PB-20261207-ASH1");
    expect(before?.status).toBe("awaiting_settlement");
    expect(before?.balanceDue).toBe(60_500);

    const first = await ledgerStore.settleByReference({
      reference: "PB-20261207-ASH1",
      amountNaira: 60_500,
      signaturePrefix: "abc123def456",
    });
    expect(first.found).toBe(true);
    expect(first.alreadySettled).toBe(false);
    expect(first.transaction?.status).toBe("cleared_to_dispatch");
    expect(first.transaction?.balanceDue).toBe(0);
    expect(first.transaction?.amountPaidVerified).toBe(60_500);

    // Replay duplicate webhook -> must return alreadySettled=true and NOT double-credit
    const replay = await ledgerStore.settleByReference({
      reference: "PB-20261207-ASH1",
      amountNaira: 60_500,
      signaturePrefix: "abc123def456",
    });
    expect(replay.found).toBe(true);
    expect(replay.alreadySettled).toBe(true);
    expect(replay.transaction?.amountPaidVerified).toBe(60_500);
  });

  it("returns found=false for an unknown QR / webhook reference", async () => {
    const missing = await ledgerStore.settleByReference({
      reference: "PB-INVALID-9999",
      amountNaira: 10_000,
      signaturePrefix: "000000000000",
    });
    expect(missing.found).toBe(false);
    expect(missing.transaction).toBeNull();
  });
});
