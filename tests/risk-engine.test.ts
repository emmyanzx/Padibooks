import { describe, expect, it } from "vitest";
import { computeCustomerProfile, evaluateCreditRisk } from "@/lib/risk-engine";
import { buildSeedTransactions } from "@/lib/seed-data";

describe("Customer Trust Score & Risk Guardrail Engine", () => {
  const seed = buildSeedTransactions();

  it("flags high risk when repeat late payer Emeka asks for ₦130,000 more credit on top of ₦40,000 existing debt", () => {
    const risk = evaluateCreditRisk("Emeka", 130_000, seed, "transfer");

    expect(risk.level).toBe("high");
    expect(risk.existingUnpaidBalance).toBe(40_000);
    expect(risk.projectedExposure).toBe(170_000);
    expect(risk.priorOrderCount).toBe(3);
    expect(risk.onTimeRatePercent).toBeLessThan(70);
    expect(risk.trustScore).toBeLessThan(65);
    expect(risk.headline).toContain("₦40,000");
    expect(risk.headline).toContain("₦170,000");
  });

  it("rates reliable customer Mama Chinedu with high trust and low risk on small credit", () => {
    const profile = computeCustomerProfile("Mama Chinedu", seed);
    expect(profile.trustScore).toBeGreaterThanOrEqual(85);
    expect(profile.onTimeRatePercent).toBe(100);
    expect(profile.unpaidBalance).toBe(0);

    const risk = evaluateCreditRisk("Mama Chinedu", 15_000, seed, "transfer");
    expect(risk.level).toBe("low");
  });

  it("warns cautiously when extending credit to a brand-new customer", () => {
    const risk = evaluateCreditRisk("Chidi NewBuyer", 45_000, seed, "credit");
    expect(risk.level).toBe("medium");
    expect(risk.priorOrderCount).toBe(0);
    expect(risk.onTimeRatePercent).toBeNull();
  });

  it("keeps credit risk low for a prepaid order while warning against fake alerts", () => {
    const risk = evaluateCreditRisk("Tunde Balogun", 0, seed, "transfer");
    expect(risk.level).toBe("low");
    expect(risk.projectedExposure).toBe(0);
    expect(risk.reasons.join(" ")).toMatch(/Paystack HMAC webhook/i);
  });
});
