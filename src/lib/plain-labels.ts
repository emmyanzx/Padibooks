import { formatNaira } from "@/lib/naira";
import type {
  CustomerTrustProfile,
  RiskAssessment,
  TransactionRecord,
} from "@/lib/schemas";

export function describeSaleStatus(tx: TransactionRecord): {
  label: string;
  tone: "paid" | "partial" | "unpaid";
  detail: string;
} {
  if (tx.status === "cleared_to_dispatch" || tx.balanceDue <= 0) {
    if (tx.settlementChannel === "paystack_verified" || tx.webhookVerifiedAtIso) {
      return {
        label: "Payment confirmed",
        tone: "paid",
        detail: "Confirmed directly by Paystack.",
      };
    }
    return {
      label: "Paid",
      tone: "paid",
      detail: "Marked paid in your book.",
    };
  }
  if (tx.status === "partial_credit" || tx.amountPaidVerified > 0) {
    return {
      label: "Part-paid",
      tone: "partial",
      detail: `${formatNaira(tx.amountPaidVerified)} paid, ${formatNaira(tx.balanceDue)} left.`,
    };
  }
  return {
    label: "Owes you",
    tone: "unpaid",
    detail: `${formatNaira(tx.balanceDue)} still unpaid.`,
  };
}

export function describeCustomerFact(profile: CustomerTrustProfile): {
  text: string;
  tone: "neutral" | "good" | "warn";
} {
  if (profile.totalOrders <= 1 && profile.overdueCount === 0) {
    return { text: "New customer", tone: "neutral" };
  }
  if (profile.overdueCount > 0) {
    const times = profile.overdueCount === 1 ? "1 time" : `${profile.overdueCount} times`;
    return {
      text: `Paid late ${times} out of ${profile.totalOrders}`,
      tone: "warn",
    };
  }
  if (profile.onTimeRatePercent !== null && profile.onTimeRatePercent >= 85) {
    return {
      text: `Always on time (${profile.totalOrders} sales)`,
      tone: "good",
    };
  }
  return {
    text: `${profile.totalOrders} ${profile.totalOrders === 1 ? "sale" : "sales"} in your book`,
    tone: "neutral",
  };
}

export function describeDraftHistoryFact(
  customerName: string,
  risk: RiskAssessment,
): { headline: string; detail: string; tone: "neutral" | "good" | "warn" } {
  if (risk.priorOrderCount === 0) {
    return {
      headline: "New customer",
      detail: `This is the first time ${customerName} is appearing in your book.`,
      tone: "neutral",
    };
  }
  if (risk.existingUnpaidBalance > 0) {
    return {
      headline: `Already owes you ${formatNaira(risk.existingUnpaidBalance)}`,
      detail: `Adding this sale brings their total unpaid balance to ${formatNaira(risk.projectedExposure)}.`,
      tone: "warn",
    };
  }
  if (risk.averageDaysLate >= 2) {
    return {
      headline: `Usually pays about ${Math.round(risk.averageDaysLate)} days late`,
      detail: "Send a WhatsApp reminder with a Paystack link as soon as you save.",
      tone: "warn",
    };
  }
  return {
    headline: `Good record (${risk.priorOrderCount} past ${risk.priorOrderCount === 1 ? "sale" : "sales"})`,
    detail: "No unpaid balance before this sale.",
    tone: "good",
  };
}

export function daysSinceIso(iso: string, fallbackDaysLate = 0): number {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return Math.max(fallbackDaysLate, Number.isFinite(diff) ? Math.max(0, diff) : 0);
}
