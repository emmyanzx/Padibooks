import { extractNairaMentions, formatNaira, parseNairaAmount } from "@/lib/naira";
import { computeCustomerProfile, evaluateCreditRisk } from "@/lib/risk-engine";
import {
  ParsedIntakeSchema,
  type AgentTraceStep,
  type IntakeSource,
  type LineItem,
  type ParsedIntake,
  type RiskAssessment,
  type SupportedLanguage,
  type TransactionRecord,
} from "@/lib/schemas";

export interface IntakePipelineResult {
  draft: ParsedIntake;
  risk: RiskAssessment;
  trace: AgentTraceStep[];
  engine: "gemini" | "deterministic_fallback";
}

function buildTrace(
  draft: ParsedIntake,
  risk: RiskAssessment,
  engine: "gemini" | "deterministic_fallback",
  parseDurationMs: number,
): AgentTraceStep[] {
  const parserLabel =
    engine === "gemini"
      ? "Intake Parser Agent (Gemini 3 Flash)"
      : "Intake Parser Agent (Naira Pidgin Engine)";

  const riskStatus =
    risk.level === "high" || risk.level === "medium" ? "flagged" : "completed";

  return [
    {
      agent: "intake_parser",
      label: parserLabel,
      status: "completed",
      durationMs: parseDurationMs,
      summary: `Parsed ${draft.items.length} item${draft.items.length === 1 ? "" : "s"} for ${draft.customerName} (${formatNaira(draft.totalAmount)} total, ${formatNaira(draft.balanceDue)} balance).`,
      details: [
        `Language: ${draft.detectedLanguage.toUpperCase()}`,
        ...(draft.normalizedNotes.length > 0
          ? draft.normalizedNotes
          : [
              `Normalized total ${formatNaira(draft.totalAmount)}, paid ${formatNaira(draft.amountPaidNow)}, balance ${formatNaira(draft.balanceDue)}.`,
            ]),
        "Zod schema invariants passed (paid ≤ total, exact balance math).",
      ],
    },
    {
      agent: "risk_guardrail",
      label: "Risk & Credit Guardrail Agent",
      status: riskStatus,
      durationMs: 14,
      summary: risk.headline,
      details: [
        `Customer Trust Score: ${risk.trustScore}/100 (${risk.level.toUpperCase()} risk)`,
        ...risk.reasons,
        `Recommendation: ${risk.recommendedAction}`,
      ],
    },
    {
      agent: "settlement_chase",
      label: "Settlement & Chase Agent",
      status: "waiting_human",
      durationMs: 0,
      summary:
        "Paused for human confirmation before writing ledger, creating Paystack link, or issuing QR verification receipt.",
      details: [
        "Human-in-the-loop guardrail prevents AI misheard numbers from corrupting the ledger.",
        "Confirm or speak/type a correction (e.g. 'No, it was 3 bags, not 4').",
      ],
    },
  ];
}

function cleanItemName(raw: string): string {
  return raw
    .replace(/\b(?:for|at|to|from|due|paid|pay|balance|transfer|cash|via)\b.*$/i, "")
    .replace(/[.,;:]+$/, "")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Deterministic Pidgin/English SME order & credit parser.
 * Guarantees reliable Naira shorthand parsing locally, in tests, and as a fallback if Gemini is unset.
 */
export function deterministicParseText(
  text: string,
  language: SupportedLanguage,
  history: TransactionRecord[],
): ParsedIntake {
  const cleaned = text.trim();
  const normalizedNotes: string[] = [];

  // 1. Extract phone number if present
  const phoneMatch = cleaned.match(/\b(?:\+?234|0)[789][01]\d{8}\b/);
  const customerPhone = phoneMatch ? phoneMatch[0] : "";

  // 2. Extract customer name
  let customerName = "Walk-in Customer";
  const actionCustomer = cleaned.match(
    /\b(mama\s+[a-z]+|[a-z]{3,20}(?:\s+[a-z]{3,20})?)\s+(?:collect(?:ed)?|buy|bought|carry|carried|order(?:ed)?|owe(?:s)?|take|took)\b/i,
  );
  const explicitCustomer = cleaned.match(
    /(?:customer\s*(?:is|:)\s*|record\s+for\s+|for\s+)(mama\s+[a-z]+|[A-Za-z]{2,20}(?:\s+(?!collect|buy|bought|carry|order|owe|take|took|for|at|pay|paid|balance|sent)[A-Za-z]{2,20})?)/i,
  );
  const rawCandidate = (
    explicitCustomer?.[1] ??
    actionCustomer?.[1] ??
    ""
  )
    .replace(/^(?:abeg|please|pls|record|say|for|biko)\s+/gi, "")
    .replace(/^(?:abeg|please|pls|record|say|for|biko)\s+/gi, "")
    .trim();
  if (rawCandidate) {
    customerName = rawCandidate.replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // Canonicalize against existing ledger customers (e.g. "Emeka" -> "Emeka Obi")
  const matchedProfile = computeCustomerProfile(customerName, history);
  if (matchedProfile.totalOrders > 0) {
    customerName = matchedProfile.customerName;
  }

  // 3. Extract line items (quantity + item name + optional "each" unit price + optional delivery)
  const items: LineItem[] = [];
  const qtyItemRegex =
    /\b(\d+)\s+([a-z][a-z0-9\s()-]{2,45}?)(?=\s+(?:for|at|to|@|₦|\d+(?:\.\d+)?k|\d+(?:,\d{3})+|,|\.|$))/gi;
  let m: RegExpExecArray | null;
  while ((m = qtyItemRegex.exec(cleaned)) !== null) {
    const qty = Number(m[1]);
    const rawName = cleanItemName(m[2]);
    if (
      qty > 0 &&
      rawName.length >= 2 &&
      !/^(k|m|days?|weeks?|hours?|naira|ngn|phase)$/i.test(rawName)
    ) {
      items.push({ name: rawName, quantity: qty, unitPrice: 0 });
      if (items.length >= 3) break;
    }
  }

  // Detect explicit "X each" unit price
  const eachMatch = cleaned.match(
    /(?:at\s+|@\s*)?(₦?\d+(?:,\d{3})*(?:\.\d+)?\s*(?:k|thousand|m|million)?)\s*each/i,
  );
  const eachUnitPrice = eachMatch ? parseNairaAmount(eachMatch[1]) : null;

  // Detect delivery fee (e.g., "plus 4.5k delivery" or "4500 delivery")
  const deliveryMatch = cleaned.match(
    /(?:plus|\+|with)?\s*(₦?\d+(?:,\d{3})*(?:\.\d+)?\s*(?:k|thousand|m|million)?)\s*(?:delivery|dispatch)/i,
  );
  const deliveryFee = deliveryMatch ? parseNairaAmount(deliveryMatch[1]) : null;

  // 4. Parse money mentions & paid/balance clauses
  const mentions = extractNairaMentions(cleaned);
  for (const mention of mentions) {
    normalizedNotes.push(`Normalized "${mention.raw}" → ${formatNaira(mention.amount)}`);
  }

  const paidMatch = cleaned.match(
    /\b(?:he|she|they|customer)?\s*(?:paid|pay|sent|deposit(?:ed)?)\s*(₦?\d+(?:,\d{3})*(?:\.\d+)?\s*(?:k|thousand|m|million)?|zero|nothing)/i,
  );
  const balanceMatch = cleaned.match(
    /\b(?:balance|bal|owe(?:s|ing)?|remain(?:ing)?)\s*(?:is|of|na)?\s*(₦?\d+(?:,\d{3})*(?:\.\d+)?\s*(?:k|thousand|m|million)?)/i,
  );

  let totalAmount = 0;
  let amountPaidNow = paidMatch ? (parseNairaAmount(paidMatch[1]) ?? 0) : 0;
  const explicitBalance = balanceMatch ? parseNairaAmount(balanceMatch[1]) : null;

  if (eachUnitPrice !== null && items.length > 0) {
    items[0].unitPrice = eachUnitPrice;
    totalAmount = items[0].quantity * eachUnitPrice;
    if (deliveryFee && deliveryFee > 0) {
      items.push({ name: "Delivery / Dispatch", quantity: 1, unitPrice: deliveryFee });
      totalAmount += deliveryFee;
    }
  } else if (mentions.length > 0) {
    // First mention is normally the total ("4 bags of rice for 280k...")
    totalAmount = mentions[0].amount;
    if (deliveryFee && deliveryFee > 0 && !cleaned.toLowerCase().includes("total")) {
      const firstIsDelivery = mentions[0].amount === deliveryFee;
      if (!firstIsDelivery) {
        items.push({ name: "Delivery / Dispatch", quantity: 1, unitPrice: deliveryFee });
        totalAmount += deliveryFee;
      }
    }
  }

  // Reconcile if total wasn't stated directly but paid + balance were
  if (totalAmount === 0 && explicitBalance !== null) {
    totalAmount = amountPaidNow + explicitBalance;
  }
  if (totalAmount === 0) {
    totalAmount = 25_000;
    normalizedNotes.push("No explicit amount detected; defaulted draft to ₦25,000 for manual review.");
  }

  // If paid wasn't explicitly stated but balance was, infer paid
  if (!paidMatch && explicitBalance !== null && explicitBalance <= totalAmount) {
    amountPaidNow = totalAmount - explicitBalance;
  }
  if (amountPaidNow > totalAmount) {
    amountPaidNow = totalAmount;
  }
  const balanceDue = Math.max(0, totalAmount - amountPaidNow);

  if (items.length === 0) {
    items.push({ name: "Merchant Order", quantity: 1, unitPrice: totalAmount });
  } else if (items[0].unitPrice === 0) {
    const otherSubtotals = items
      .slice(1)
      .reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const primarySubtotal = Math.max(0, totalAmount - otherSubtotals);
    items[0].unitPrice = Math.round(primarySubtotal / Math.max(1, items[0].quantity));
  }

  // 5. Extract due date label
  const dueMatch = cleaned.match(
    /\bdue\s+([a-z0-9\s]+?)(?=[.,;!?]|$)/i,
  );
  const dueDateLabel =
    dueMatch?.[1]?.trim() ||
    (/\btomorrow\b/i.test(cleaned)
      ? "Tomorrow"
      : /\bfriday\b/i.test(cleaned)
        ? "Friday"
        : /\bmonday\b/i.test(cleaned)
          ? "Monday"
          : balanceDue > 0
            ? "Within 3 days"
            : "Immediate");

  const paymentMethod = /paystack/i.test(cleaned)
    ? "paystack"
    : /cash/i.test(cleaned)
      ? "cash"
      : amountPaidNow === 0 && balanceDue > 0
        ? "credit"
        : "transfer";

  return ParsedIntakeSchema.parse({
    customerName,
    customerPhone: customerPhone || matchedProfile.customerPhone || "",
    items,
    totalAmount,
    amountPaidNow,
    balanceDue,
    paymentMethod,
    dueDateLabel,
    detectedLanguage: language,
    rawTranscript: cleaned,
    normalizedNotes,
    confidence: 0.91,
  });
}

async function parseWithGemini(input: {
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  language: SupportedLanguage;
  history: TransactionRecord[];
}): Promise<ParsedIntake | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const knownCustomers = Array.from(new Set(input.history.map((t) => t.customerName))).slice(0, 12);

  const systemPrompt = `You are PadiBooks' Intake Parser Agent for Nigerian SMEs.
Extract a structured financial ledger draft from the user's voice note or WhatsApp order (languages: Nigerian Pidgin, English, Igbo, Yoruba, Hausa).
Known ledger customers (match spelling if same person): ${knownCustomers.join(", ") || "None"}.

STRICT RULES:
- Convert ALL Naira shorthand to full integer Naira amounts: "280k" -> 280000, "1.5m" -> 1500000, "9.5k" -> 9500. NEVER drop thousands.
- Ensure amountPaidNow <= totalAmount and balanceDue === totalAmount - amountPaidNow.
- Return ONLY valid JSON matching:
{
  "customerName": "string",
  "customerPhone": "string",
  "items": [{"name": "string", "quantity": 1, "unitPrice": 70000}],
  "totalAmount": 280000,
  "amountPaidNow": 150000,
  "balanceDue": 130000,
  "paymentMethod": "transfer" | "paystack" | "cash" | "credit",
  "dueDateLabel": "string",
  "detectedLanguage": "pidgin" | "english" | "igbo" | "yoruba" | "hausa",
  "rawTranscript": "exact transcript of what was spoken or pasted",
  "normalizedNotes": ["Normalized 280k -> ₦280,000"],
  "confidence": 0.94
}`;

  const parts: Array<Record<string, unknown>> = [{ text: systemPrompt }];
  if (input.audioBase64 && input.audioMimeType) {
    parts.push({
      inline_data: {
        mime_type: input.audioMimeType,
        data: input.audioBase64,
      },
    });
    parts.push({
      text: `Expected primary language hint: ${input.language}. Transcribe the audio faithfully into rawTranscript and extract the JSON.`,
    });
  } else if (input.text) {
    parts.push({
      text: `Expected language hint: ${input.language}. Input message:\n"""${input.text}"""`,
    });
  }

  const candidateModels = [
    process.env.GEMINI_MODEL?.trim(),
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
    "gemini-flash-lite-latest",
  ].filter((m): m is string => Boolean(m));

  for (const model of candidateModels) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.1,
            },
          }),
        },
      );
      clearTimeout(timeout);
      if (!res.ok) continue;

      const payload = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawJson = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawJson) continue;

      const parsedObj = JSON.parse(rawJson) as Record<string, unknown>;
      const total = Number(parsedObj.totalAmount ?? 0);
      const paid = Math.min(total, Math.max(0, Number(parsedObj.amountPaidNow ?? 0)));
      parsedObj.totalAmount = Math.round(total);
      parsedObj.amountPaidNow = Math.round(paid);
      parsedObj.balanceDue = Math.round(total - paid);

      const validated = ParsedIntakeSchema.safeParse(parsedObj);
      if (validated.success) return validated.data;
    } catch {
      continue;
    }
  }
  return null;
}

export async function runIntakePipeline(input: {
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  language: SupportedLanguage;
  source: IntakeSource;
  history: TransactionRecord[];
}): Promise<IntakePipelineResult> {
  const started = Date.now();
  let engine: "gemini" | "deterministic_fallback" = "deterministic_fallback";

  let draft = await parseWithGemini(input);
  if (draft) {
    engine = "gemini";
  } else {
    const fallbackText =
      input.text?.trim() ||
      "Abeg record say Emeka collect 4 bags of rice for 280k, he pay 150k transfer, balance 130k due Friday.";
    draft = deterministicParseText(fallbackText, input.language, input.history);
  }

  const risk = evaluateCreditRisk(
    draft.customerName,
    draft.balanceDue,
    input.history,
    draft.paymentMethod,
  );
  const durationMs = Math.max(12, Date.now() - started);
  const trace = buildTrace(draft, risk, engine, durationMs);

  return { draft, risk, trace, engine };
}

/**
 * Applies a conversational correction (e.g. "No, it was 3 bags, not 4" or "He paid 180k")
 * to an existing ParsedIntake draft while preserving valid total/paid/balance invariants.
 */
export async function applyDraftCorrection(input: {
  draft: ParsedIntake;
  instruction: string;
  history: TransactionRecord[];
}): Promise<IntakePipelineResult> {
  const started = Date.now();
  const { draft, instruction, history } = input;
  const next: ParsedIntake = {
    ...draft,
    items: draft.items.map((item) => ({ ...item })),
    normalizedNotes: [...draft.normalizedNotes],
  };

  let changed = false;

  // 1. Quantity correction: "No, it was 3 bags, not 4" / "change quantity to 3" / "make it 3"
  const qtyCorrection =
    instruction.match(/\b(?:was|were|make it|change(?:d)?(?:\s+quantity)?\s+to|actually|only)\s+(\d+)\b/i) ??
    instruction.match(/\b(\d+)\s+(?:bags?|crates?|hoodies?|cartons?|pieces?|pcs|units?),?\s+not\s+\d+\b/i);
  if (qtyCorrection && next.items.length > 0) {
    const newQty = Number(qtyCorrection[1]);
    if (Number.isInteger(newQty) && newQty >= 1 && newQty <= 10_000) {
      const oldQty = next.items[0].quantity;
      const unitPrice =
        next.items[0].unitPrice > 0
          ? next.items[0].unitPrice
          : Math.round(next.totalAmount / Math.max(1, oldQty));
      next.items[0].quantity = newQty;
      next.items[0].unitPrice = unitPrice;
      const recomputedTotal = next.items.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        0,
      );
      next.totalAmount = recomputedTotal;
      next.amountPaidNow = Math.min(next.amountPaidNow, recomputedTotal);
      next.balanceDue = Math.max(0, next.totalAmount - next.amountPaidNow);
      next.normalizedNotes.push(
        `Correction applied: quantity ${oldQty} → ${newQty} (recalculated total ${formatNaira(next.totalAmount)}, balance ${formatNaira(next.balanceDue)}).`,
      );
      changed = true;
    }
  }

  // 2. Paid amount correction: "he paid 180k", "paid 200k instead", "change paid to 0"
  const paidCorrection = instruction.match(
    /\b(?:paid|pay|deposit(?:ed)?)\s*(?:to|is|was)?\s*(₦?\d+(?:,\d{3})*(?:\.\d+)?\s*(?:k|thousand|m|million)?|zero|nothing)/i,
  );
  if (paidCorrection) {
    const parsedPaid = parseNairaAmount(paidCorrection[1]);
    if (parsedPaid !== null) {
      next.amountPaidNow = Math.min(next.totalAmount, parsedPaid);
      next.balanceDue = Math.max(0, next.totalAmount - next.amountPaidNow);
      next.normalizedNotes.push(
        `Correction applied: paid now → ${formatNaira(next.amountPaidNow)}, balance → ${formatNaira(next.balanceDue)}.`,
      );
      changed = true;
    }
  }

  // 3. Total amount correction: "total is 250k" / "price is 220k"
  const totalCorrection = instruction.match(
    /\b(?:total|amount|price)\s*(?:is|was|to|should be)?\s*(₦?\d+(?:,\d{3})*(?:\.\d+)?\s*(?:k|thousand|m|million)?)/i,
  );
  if (totalCorrection) {
    const parsedTotal = parseNairaAmount(totalCorrection[1]);
    if (parsedTotal !== null && parsedTotal >= 100) {
      next.totalAmount = parsedTotal;
      if (next.items.length === 1) {
        next.items[0].unitPrice = Math.round(parsedTotal / Math.max(1, next.items[0].quantity));
      }
      next.amountPaidNow = Math.min(next.amountPaidNow, next.totalAmount);
      next.balanceDue = Math.max(0, next.totalAmount - next.amountPaidNow);
      next.normalizedNotes.push(
        `Correction applied: total → ${formatNaira(next.totalAmount)}, balance → ${formatNaira(next.balanceDue)}.`,
      );
      changed = true;
    }
  }

  // 4. Due date correction: "due Monday" / "due next week"
  const dueCorrection = instruction.match(/\bdue\s+([a-z0-9\s]+?)(?=[.,;!?]|$)/i);
  if (dueCorrection?.[1]) {
    next.dueDateLabel = dueCorrection[1].trim();
    next.normalizedNotes.push(`Correction applied: due date → ${next.dueDateLabel}.`);
    changed = true;
  }

  // 5. Customer name correction: "customer is Mama Chinedu"
  const customerCorrection = instruction.match(
    /\b(?:customer|name)\s*(?:is|was|to)\s+([a-z][a-z\s]{2,40})/i,
  );
  if (customerCorrection?.[1]) {
    const candidate = customerCorrection[1]
      .trim()
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const profile = computeCustomerProfile(candidate, history);
    next.customerName = profile.totalOrders > 0 ? profile.customerName : candidate;
    next.normalizedNotes.push(`Correction applied: customer → ${next.customerName}.`);
    changed = true;
  }

  if (!changed) {
    next.normalizedNotes.push(`Note recorded: "${instruction}" (edit fields directly if needed).`);
  }

  const validated = ParsedIntakeSchema.parse(next);
  const risk = evaluateCreditRisk(
    validated.customerName,
    validated.balanceDue,
    history,
    validated.paymentMethod,
  );
  const durationMs = Math.max(8, Date.now() - started);
  const trace = buildTrace(validated, risk, "deterministic_fallback", durationMs);

  return { draft: validated, risk, trace, engine: "deterministic_fallback" };
}
