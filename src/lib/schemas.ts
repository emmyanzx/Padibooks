import { z } from "zod";

export const SUPPORTED_INTAKE_LANGUAGES = [
  "pidgin",
  "english",
  "igbo",
  "yoruba",
  "hausa",
] as const;

export type SupportedLanguage = (typeof SUPPORTED_INTAKE_LANGUAGES)[number];

export const BETA_LANGUAGES: ReadonlySet<SupportedLanguage> = new Set([
  "igbo",
  "yoruba",
  "hausa",
]);

export const IntakeSourceSchema = z.enum(["voice", "whatsapp", "sample"]);
export type IntakeSource = z.infer<typeof IntakeSourceSchema>;

export const LineItemSchema = z.object({
  name: z.string().trim().min(1, "Item name is required").max(120),
  quantity: z.number().int().min(1).max(10_000).default(1),
  unitPrice: z.number().int().min(0).max(1_000_000_000),
});
export type LineItem = z.infer<typeof LineItemSchema>;

export const ParsedIntakeSchema = z
  .object({
    customerName: z.string().trim().min(1, "Customer name is required").max(120),
    customerPhone: z.string().trim().max(32).optional().default(""),
    items: z.array(LineItemSchema).min(1, "At least one item is required"),
    totalAmount: z.number().int().min(100, "Total amount must be at least ₦100").max(1_000_000_000),
    amountPaidNow: z.number().int().min(0).max(1_000_000_000),
    balanceDue: z.number().int().min(0).max(1_000_000_000),
    paymentMethod: z.enum(["transfer", "paystack", "cash", "credit"]).default("transfer"),
    dueDateLabel: z.string().trim().max(60).optional().default(""),
    detectedLanguage: z.enum(SUPPORTED_INTAKE_LANGUAGES).default("pidgin"),
    rawTranscript: z.string().trim().min(1).max(4000),
    normalizedNotes: z.array(z.string()).default([]),
    confidence: z.number().min(0).max(1).default(0.9),
  })
  .refine((data) => data.amountPaidNow <= data.totalAmount, {
    message: "Amount paid now cannot exceed total amount.",
    path: ["amountPaidNow"],
  })
  .refine((data) => data.balanceDue === data.totalAmount - data.amountPaidNow, {
    message: "Balance due must equal totalAmount minus amountPaidNow.",
    path: ["balanceDue"],
  });

export type ParsedIntake = z.infer<typeof ParsedIntakeSchema>;

export const AgentTraceStepSchema = z.object({
  agent: z.enum(["intake_parser", "risk_guardrail", "settlement_chase"]),
  label: z.string(),
  status: z.enum(["completed", "flagged", "waiting_human"]),
  durationMs: z.number().int().min(0),
  summary: z.string(),
  details: z.array(z.string()).default([]),
});
export type AgentTraceStep = z.infer<typeof AgentTraceStepSchema>;

export const RiskLevelSchema = z.enum(["low", "medium", "high"]);
export type RiskLevel = z.infer<typeof RiskLevelSchema>;

export const RiskAssessmentSchema = z.object({
  level: RiskLevelSchema,
  trustScore: z.number().int().min(0).max(100),
  onTimeRatePercent: z.number().int().min(0).max(100).nullable(),
  averageDaysLate: z.number().min(0),
  existingUnpaidBalance: z.number().int().min(0),
  projectedExposure: z.number().int().min(0),
  priorOrderCount: z.number().int().min(0),
  headline: z.string(),
  reasons: z.array(z.string()),
  recommendedAction: z.string(),
});
export type RiskAssessment = z.infer<typeof RiskAssessmentSchema>;

export const TransactionStatusSchema = z.enum([
  "awaiting_settlement",
  "partial_credit",
  "cleared_to_dispatch",
]);
export type TransactionStatus = z.infer<typeof TransactionStatusSchema>;

export interface TransactionRecord {
  id: string;
  reference: string;
  customerName: string;
  customerPhone: string;
  items: LineItem[];
  totalAmount: number;
  amountPaidVerified: number;
  amountClaimedUnverified: number;
  balanceDue: number;
  status: TransactionStatus;
  dueDateLabel: string;
  dueAtIso: string | null;
  createdAtIso: string;
  settledAtIso: string | null;
  daysLate: number;
  source: IntakeSource;
  detectedLanguage: SupportedLanguage;
  rawTranscript: string;
  paystackAuthorizationUrl: string | null;
  paystackMode: "live_test" | "demo_hmac";
  webhookVerifiedAtIso: string | null;
  webhookSignaturePrefix: string | null;
  settlementChannel?: "paystack_verified" | "merchant_manual" | null;
  riskSnapshot: RiskAssessment;
}

export interface CustomerTrustProfile {
  customerName: string;
  customerPhone: string;
  trustScore: number;
  onTimeRatePercent: number | null;
  averageDaysLate: number;
  totalOrders: number;
  totalSpent: number;
  unpaidBalance: number;
  overdueCount: number;
  riskTier: RiskLevel;
}

export const CorrectionRequestSchema = z.object({
  draft: ParsedIntakeSchema,
  instruction: z.string().trim().min(2, "Tell PadiBooks what to change.").max(500),
});

export const CommitTransactionSchema = z.object({
  draft: ParsedIntakeSchema,
  source: IntakeSourceSchema.default("voice"),
  customerEmail: z.string().email().optional(),
});

export const ManualPaymentSchema = z.object({
  amountNaira: z.number().int().min(100, "Amount must be at least ₦100").max(1_000_000_000),
  method: z.enum(["cash", "bank_transfer"]).default("cash"),
});

export const PaystackWebhookPayloadSchema = z.object({
  event: z.string(),
  data: z.object({
    reference: z.string().min(3),
    amount: z.number().int().positive(), // Paystack amounts are in kobo
    status: z.string(),
    currency: z.string().optional(),
    paid_at: z.string().optional(),
  }),
});
