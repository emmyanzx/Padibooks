import type { IntakeSource, SupportedLanguage } from "@/lib/schemas";

export interface DemoSample {
  id: string;
  label: string;
  badge: string;
  source: IntakeSource;
  language: SupportedLanguage;
  transcript: string;
  spokenHint: string;
}

export const DEMO_SAMPLES: DemoSample[] = [
  {
    id: "pidgin-emeka-credit",
    label: "Pidgin Voice: Emeka Rice Credit",
    badge: "Triggers High-Risk Guardrail",
    source: "voice",
    language: "pidgin",
    transcript:
      "Abeg record say Emeka collect 4 bags of rice for 280k, he pay 150k transfer, balance 130k due Friday.",
    spokenHint: "Nigerian Pidgin · tests Naira shorthand (280k/150k/130k) + repeat late-payer check",
  },
  {
    id: "whatsapp-hoodie-order",
    label: "WhatsApp Paste: Lekki Hoodie Order",
    badge: "Anti-Fake-Alert QR Flow",
    source: "whatsapp",
    language: "english",
    transcript:
      "Customer: Sola Adeyemi (08095551234). Pls send 2 black hoodies size L to Lekki Phase 1, 28k each plus 4.5k delivery. Sending Paystack link before dispatch.",
    spokenHint: "Messy WhatsApp DM → itemized checkout link + Cleared to Dispatch QR gate",
  },
  {
    id: "igbo-beta-chinedu",
    label: "Igbo/English (Beta): Mama Chinedu",
    badge: "High-Trust Repeat Buyer",
    source: "voice",
    language: "igbo",
    transcript:
      "Biko record for Mama Chinedu, 5 crates of Maltina at 9.5k each, she pay 30k transfer, balance 17.5k due Tomorrow.",
    spokenHint: "Code-switched Igbo/English (Beta) · tests 95% Trust Score low-risk approval",
  },
];
