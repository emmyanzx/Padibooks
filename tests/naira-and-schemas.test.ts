import { describe, expect, it } from "vitest";
import { extractNairaMentions, formatNaira, parseNairaAmount } from "@/lib/naira";
import { ParsedIntakeSchema } from "@/lib/schemas";

describe("parseNairaAmount & formatNaira", () => {
  it("normalizes Nigerian Naira shorthand accurately", () => {
    expect(parseNairaAmount("280k")).toBe(280_000);
    expect(parseNairaAmount("₦280K")).toBe(280_000);
    expect(parseNairaAmount("280 thousand")).toBe(280_000);
    expect(parseNairaAmount("1.5m")).toBe(1_500_000);
    expect(parseNairaAmount("NGN 45,000")).toBe(45_000);
    expect(parseNairaAmount("₦150,000")).toBe(150_000);
    expect(parseNairaAmount("zero")).toBe(0);
    expect(parseNairaAmount(0)).toBe(0);
  });

  it("rejects negative, empty, or non-money strings", () => {
    expect(parseNairaAmount("-5000")).toBeNull();
    expect(parseNairaAmount("")).toBeNull();
    expect(parseNairaAmount("four bags")).toBeNull();
    expect(parseNairaAmount(Number.NaN)).toBeNull();
  });

  it("extracts shorthand mentions in order from Pidgin text", () => {
    const mentions = extractNairaMentions(
      "Abeg record say Emeka collect 4 bags of rice for 280k, he pay 150k transfer, balance 130k due Friday",
    );
    expect(mentions.map((m) => m.amount)).toEqual([280_000, 150_000, 130_000]);
  });

  it("formats currency with ₦ symbol and commas", () => {
    expect(formatNaira(280_000)).toBe("₦280,000");
    expect(formatNaira(0)).toBe("₦0");
  });
});

describe("ParsedIntakeSchema invariants", () => {
  it("accepts a balanced credit sale", () => {
    const res = ParsedIntakeSchema.safeParse({
      customerName: "Emeka Obi",
      customerPhone: "08031234567",
      items: [{ name: "Bags of Rice", quantity: 4, unitPrice: 70_000 }],
      totalAmount: 280_000,
      amountPaidNow: 150_000,
      balanceDue: 130_000,
      paymentMethod: "transfer",
      dueDateLabel: "Friday",
      detectedLanguage: "pidgin",
      rawTranscript: "Emeka collect 4 bags of rice for 280k, pay 150k, balance 130k",
    });
    expect(res.success).toBe(true);
  });

  it("rejects mismatched balance or overpayment", () => {
    const bad = ParsedIntakeSchema.safeParse({
      customerName: "Emeka Obi",
      items: [{ name: "Bags of Rice", quantity: 4, unitPrice: 70_000 }],
      totalAmount: 280_000,
      amountPaidNow: 300_000,
      balanceDue: 0,
      rawTranscript: "bad math",
    });
    expect(bad.success).toBe(false);
  });
});
