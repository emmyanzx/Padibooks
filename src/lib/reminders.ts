import { formatNaira } from "@/lib/naira";
import type { SupportedLanguage, TransactionRecord } from "@/lib/schemas";

export const REMINDER_LANGUAGE_LABELS: Record<
  SupportedLanguage,
  { name: string; tag: string }
> = {
  pidgin: { name: "Pidgin", tag: "Primary" },
  english: { name: "English", tag: "Primary" },
  igbo: { name: "Igbo", tag: "Local" },
  yoruba: { name: "Yoruba", tag: "Local" },
  hausa: { name: "Hausa", tag: "Local" },
};

function sanitizeWhatsappPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0") && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export function buildPaymentReminder(
  tx: Pick<
    TransactionRecord,
    | "customerName"
    | "customerPhone"
    | "reference"
    | "balanceDue"
    | "totalAmount"
    | "dueDateLabel"
    | "items"
    | "paystackAuthorizationUrl"
  >,
  language: SupportedLanguage,
  appBaseUrl: string,
): { language: SupportedLanguage; message: string; whatsappUrl: string } {
  const firstName = tx.customerName.trim().split(/\s+/)[0] || "Customer";
  const amountDue = tx.balanceDue > 0 ? tx.balanceDue : tx.totalAmount;
  const formattedDue = formatNaira(amountDue);
  const itemSummary = tx.items
    .map((i) => `${i.quantity}x ${i.name}`)
    .join(", ");
  const dueNote = tx.dueDateLabel ? ` (${tx.dueDateLabel})` : "";
  const verifyLink = `${appBaseUrl.replace(/\/$/, "")}/verify/${encodeURIComponent(tx.reference)}`;

  let message: string;
  switch (language) {
    case "pidgin":
      message = `Hello ${firstName}, gentle reminder for your order (${itemSummary}). Your balance na ${formattedDue}${dueNote}. Send transfer or cash when you ready—check your receipt here: ${verifyLink}`;
      break;
    case "igbo":
      message = `Ndewo ${firstName}, biko cheta maka ahịa gị (${itemSummary}). Ego fọdụrụ bụ ${formattedDue}${dueNote}. Ziga transfer ma ọ bụ cash mgbe ị dị njikere—lelee nnata gị ebe a: ${verifyLink}`;
      break;
    case "yoruba":
      message = `Pẹlẹ o ${firstName}, iranti diẹ nipa ọja rẹ (${itemSummary}). Owo to ku jẹ ${formattedDue}${dueNote}. Fi transfer tabi owo ṣọwọ nigba ti o ba ṣetan—wo iwe-ẹri rẹ nibi: ${verifyLink}`;
      break;
    case "hausa":
      message = `Sannu ${firstName}, tunatarwa game da odar ka (${itemSummary}). Ragowar kuɗi shine ${formattedDue}${dueNote}. Tura transfer ko cash idan ka shirya—duba rasit ɗinka a nan: ${verifyLink}`;
      break;
    case "english":
    default:
      message = `Hi ${firstName}, friendly reminder for your order (${itemSummary}). Remaining balance: ${formattedDue}${dueNote}. Pay by bank transfer or cash—your live receipt is here: ${verifyLink}`;
      break;
  }

  const normalizedPhone = sanitizeWhatsappPhone(tx.customerPhone);
  const encodedText = encodeURIComponent(message);
  const whatsappUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;

  return { language, message, whatsappUrl };
}
