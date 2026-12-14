import { describe, expect, it } from "vitest";
import { applyDraftCorrection, runIntakePipeline } from "@/lib/ai/intake";
import { buildPaymentReminder } from "@/lib/reminders";
import { buildSeedTransactions } from "@/lib/seed-data";

describe("Voice/WhatsApp Intake Parser, Corrections & Multilingual Reminders", () => {
  const seed = buildSeedTransactions();

  it("parses the Nigerian Pidgin Emeka credit sale and triggers high-risk guardrail", async () => {
    const result = await runIntakePipeline({
      text: "Abeg record say Emeka collect 4 bags of rice for 280k, he pay 150k transfer, balance 130k due Friday.",
      language: "pidgin",
      source: "voice",
      history: seed,
    });

    expect(result.draft.customerName).toBe("Emeka Obi");
    expect(result.draft.items[0].quantity).toBe(4);
    expect(result.draft.totalAmount).toBe(280_000);
    expect(result.draft.amountPaidNow).toBe(150_000);
    expect(result.draft.balanceDue).toBe(130_000);
    expect(result.draft.dueDateLabel).toMatch(/friday/i);

    expect(result.risk.level).toBe("high");
    expect(result.risk.projectedExposure).toBe(170_000);
    expect(result.trace).toHaveLength(3);
    expect(result.trace[1].status).toBe("flagged");
  });

  it("parses a messy WhatsApp hoodie order with unit price + delivery fee", async () => {
    const result = await runIntakePipeline({
      text: "Customer: Sola Adeyemi (08095551234). Pls send 2 black hoodies size L to Lekki, 28k each plus 4.5k delivery.",
      language: "english",
      source: "whatsapp",
      history: seed,
    });

    expect(result.draft.customerName).toBe("Sola Adeyemi");
    expect(result.draft.customerPhone).toBe("08095551234");
    expect(result.draft.totalAmount).toBe(60_500);
    expect(result.draft.balanceDue).toBe(60_500);
    expect(result.draft.items).toHaveLength(2);
  });

  it("recalculates total & balance cleanly on conversational correction ('No, it was 3 bags, not 4')", async () => {
    const initial = await runIntakePipeline({
      text: "Abeg record say Emeka collect 4 bags of rice for 280k, he pay 150k transfer, balance 130k due Friday.",
      language: "pidgin",
      source: "voice",
      history: seed,
    });

    const corrected = await applyDraftCorrection({
      draft: initial.draft,
      instruction: "No, it was 3 bags, not 4",
      history: seed,
    });

    expect(corrected.draft.items[0].quantity).toBe(3);
    expect(corrected.draft.totalAmount).toBe(210_000);
    expect(corrected.draft.amountPaidNow).toBe(150_000);
    expect(corrected.draft.balanceDue).toBe(60_000);
    expect(corrected.risk.projectedExposure).toBe(100_000);
  });

  it("never produces a negative balance when quantity drops below amount already paid", async () => {
    const initial = await runIntakePipeline({
      text: "Abeg record say Emeka collect 4 bags of rice for 280k, he pay 150k transfer, balance 130k due Friday.",
      language: "pidgin",
      source: "voice",
      history: seed,
    });

    const corrected = await applyDraftCorrection({
      draft: initial.draft,
      instruction: "Actually make it 1 bag, not 4",
      history: seed,
    });

    expect(corrected.draft.totalAmount).toBe(70_000);
    expect(corrected.draft.amountPaidNow).toBe(70_000);
    expect(corrected.draft.balanceDue).toBe(0);
  });

  it("builds valid wa.me reminder links across all 5 Nigerian languages", () => {
    const sampleTx = seed[0];
    for (const lang of ["pidgin", "english", "igbo", "yoruba", "hausa"] as const) {
      const reminder = buildPaymentReminder(sampleTx, lang, "https://padibooks.vercel.app");
      expect(reminder.whatsappUrl).toMatch(/^https:\/\/wa\.me\/2348034567891\?text=/);
      expect(reminder.message).toContain("₦40,000");
      expect(reminder.message).toContain("/verify/PB-20261128-EMK1");
    }
  });
});
