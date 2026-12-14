import { formatNaira } from "@/lib/naira";
import type {
  CustomerTrustProfile,
  RiskAssessment,
  RiskLevel,
  TransactionRecord,
} from "@/lib/schemas";

export function normalizeCustomerKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function findMatchingCustomerRecords(
  customerName: string,
  history: TransactionRecord[],
): TransactionRecord[] {
  const target = normalizeCustomerKey(customerName);
  if (!target) return [];
  const targetFirst = target.split(" ")[0];

  return history.filter((tx) => {
    const existing = normalizeCustomerKey(tx.customerName);
    if (existing === target) return true;
    // Allow first-name match like "Emeka" -> "Emeka Obi" when >= 4 chars
    if (target.length >= 4 && existing.startsWith(`${target} `)) return true;
    if (existing.length >= 4 && target.startsWith(`${existing} `)) return true;
    if (targetFirst.length >= 4 && existing.split(" ")[0] === targetFirst && !target.includes(" ")) {
      return true;
    }
    return false;
  });
}

export function computeCustomerProfile(
  customerName: string,
  history: TransactionRecord[],
): CustomerTrustProfile {
  const matches = findMatchingCustomerRecords(customerName, history);
  const canonicalName = matches[0]?.customerName ?? customerName.trim();
  const phone = matches.find((m) => m.customerPhone)?.customerPhone ?? "";

  const totalOrders = matches.length;
  const totalSpent = matches.reduce((sum, tx) => sum + tx.totalAmount, 0);
  const unpaidBalance = matches.reduce((sum, tx) => sum + tx.balanceDue, 0);
  const overdueCount = matches.filter((tx) => tx.daysLate > 0).length;

  const evaluatedOrders = matches.filter(
    (tx) => tx.status === "cleared_to_dispatch" || tx.daysLate > 0,
  );
  const onTimeCount = evaluatedOrders.filter((tx) => tx.daysLate === 0).length;
  const onTimeRatePercent =
    evaluatedOrders.length > 0
      ? Math.round((onTimeCount / evaluatedOrders.length) * 100)
      : null;

  const averageDaysLate =
    evaluatedOrders.length > 0
      ? Number(
          (
            evaluatedOrders.reduce((sum, tx) => sum + tx.daysLate, 0) /
            evaluatedOrders.length
          ).toFixed(1),
        )
      : 0;

  let score = totalOrders === 0 ? 68 : 88;
  if (onTimeRatePercent !== null) {
    // Penalize below 100% on-time rate proportionally
    score -= Math.round((100 - onTimeRatePercent) * 0.45);
  }
  if (averageDaysLate > 0) {
    score -= Math.min(20, Math.round(averageDaysLate * 3));
  }
  if (unpaidBalance > 0) {
    score -= Math.min(20, Math.max(8, Math.round(unpaidBalance / 15_000)));
  }
  if (totalOrders >= 3 && onTimeRatePercent !== null && onTimeRatePercent >= 90 && unpaidBalance === 0) {
    score = Math.min(98, score + 8);
  }

  const trustScore = Math.max(15, Math.min(99, score));
  const riskTier: RiskLevel =
    trustScore < 55 || (unpaidBalance >= 50_000 && (onTimeRatePercent ?? 100) < 70)
      ? "high"
      : trustScore < 75 || unpaidBalance > 0
        ? "medium"
        : "low";

  return {
    customerName: canonicalName,
    customerPhone: phone,
    trustScore,
    onTimeRatePercent,
    averageDaysLate,
    totalOrders,
    totalSpent,
    unpaidBalance,
    overdueCount,
    riskTier,
  };
}

export function evaluateCreditRisk(
  customerName: string,
  proposedBalance: number,
  history: TransactionRecord[],
  paymentMethod: "transfer" | "paystack" | "cash" | "credit" = "transfer",
): RiskAssessment {
  const profile = computeCustomerProfile(customerName, history);
  const existingUnpaidBalance = profile.unpaidBalance;
  const projectedExposure = existingUnpaidBalance + Math.max(0, proposedBalance);
  const reasons: string[] = [];

  if (profile.totalOrders === 0) {
    reasons.push(`First-time customer in PadiBooks ledger (no payment track record yet).`);
  } else {
    const rateText =
      profile.onTimeRatePercent !== null
        ? `${profile.onTimeRatePercent}% on-time`
        : "no settled credit history yet";
    const lateText =
      profile.averageDaysLate > 0
        ? `avg ${profile.averageDaysLate} days late`
        : "0 days late";
    reasons.push(
      `History: ${profile.totalOrders} prior order${profile.totalOrders === 1 ? "" : "s"} (${rateText}, ${lateText}).`,
    );
  }

  if (existingUnpaidBalance > 0) {
    reasons.push(
      `Existing unpaid debt: ${formatNaira(existingUnpaidBalance)} already open on ledger.`,
    );
  }

  if (proposedBalance > 0) {
    reasons.push(
      `Proposed credit balance: ${formatNaira(proposedBalance)} → projected total exposure ${formatNaira(projectedExposure)}.`,
    );
  } else if (paymentMethod === "transfer" || paymentMethod === "paystack") {
    reasons.push(
      `Zero credit balance requested, but transfer/online payment stays locked as Awaiting Settlement until Paystack HMAC webhook clears (blocks fake alerts).`,
    );
  } else {
    reasons.push(`Full cash sale — zero credit exposure.`);
  }

  let level: RiskLevel = "low";
  let headline = `Low credit risk — ${profile.customerName} is in good standing.`;
  let recommendedAction =
    proposedBalance > 0
      ? `Approve and send Paystack balance link (${formatNaira(proposedBalance)}) via WhatsApp.`
      : `Confirm entry and hold dispatch until signed Paystack webhook verifies settlement.`;

  if (proposedBalance > 0) {
    const isRepeatLate =
      profile.onTimeRatePercent !== null && profile.onTimeRatePercent < 70;
    const isHighExposure = projectedExposure >= 100_000;

    if (
      (existingUnpaidBalance > 0 && (isHighExposure || isRepeatLate)) ||
      (isRepeatLate && proposedBalance >= 50_000)
    ) {
      level = "high";
      headline = `Credit guardrail triggered — ${profile.customerName} already owes ${formatNaira(existingUnpaidBalance)} (total exposure ${formatNaira(projectedExposure)}).`;
      recommendedAction = `Collect prior ${formatNaira(existingUnpaidBalance)} balance or require Paystack payment link before releasing full goods.`;
    } else if (
      existingUnpaidBalance > 0 ||
      isHighExposure ||
      profile.totalOrders === 0
    ) {
      level = "medium";
      headline =
        existingUnpaidBalance > 0
          ? `Heads up — ${profile.customerName} has ${formatNaira(existingUnpaidBalance)} unpaid; new exposure is ${formatNaira(projectedExposure)}.`
          : profile.totalOrders === 0
            ? `Caution — extending ${formatNaira(proposedBalance)} credit to a first-time buyer.`
            : `Moderate credit exposure (${formatNaira(projectedExposure)}) — confirm due date & send Paystack link.`;
      recommendedAction = `Confirm details, attach a Paystack checkout link for ${formatNaira(proposedBalance)}, and share a WhatsApp reminder.`;
    }
  }

  return {
    level,
    trustScore: profile.trustScore,
    onTimeRatePercent: profile.onTimeRatePercent,
    averageDaysLate: profile.averageDaysLate,
    existingUnpaidBalance,
    projectedExposure,
    priorOrderCount: profile.totalOrders,
    headline,
    reasons,
    recommendedAction,
  };
}

export function listAllCustomerProfiles(
  history: TransactionRecord[],
): CustomerTrustProfile[] {
  const seen = new Map<string, string>();
  for (const tx of history) {
    const key = normalizeCustomerKey(tx.customerName);
    if (!seen.has(key)) {
      seen.set(key, tx.customerName);
    }
  }
  return Array.from(seen.values())
    .map((name) => computeCustomerProfile(name, history))
    .sort((a, b) => b.unpaidBalance - a.unpaidBalance || a.trustScore - b.trustScore);
}
