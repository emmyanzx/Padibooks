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
  const payLink = tx.paystackAuthorizationUrl || verifyLink;

  let message: string;
  switch (language) {
    case "pidgin":
      message = `Hello ${firstName}, quick reminder from PadiBooks for your order (${itemSummary}). Your balance na ${formattedDue}${dueNote}. Abeg use dis verified Paystack link pay so your receipt go clear sharp-sharp (no screenshot wahala): ${payLink} | Verify receipt: ${verifyLink}`;
      break;
    case "igbo":
      message = `Ndewo ${firstName}, ncheta dị nkenke maka ahịa gị (${itemSummary}). Ego fọdụrụ bụ ${formattedDue}${dueNote}. Biko jiri njikọ Paystack a kwụọ ụgwọ ka nnata gị pụta ozugbo: ${payLink} | Lelee nnata: ${verifyLink}`;
      break;
    case "yoruba":
      message = `Pẹlẹ o ${firstName}, iranti diẹ nipa ọja rẹ (${itemSummary}). Owo to ku jẹ ${formattedDue}${dueNote}. Jọwọ lo ọna asopọ Paystack yii lati sanwo ki iwe-ẹri rẹ le jẹrisi lẹsẹkẹsẹ: ${payLink} | Ṣayẹwo iwe-ẹri: ${verifyLink}`;
      break;
    case "hausa":
      message = `Sannu ${firstName}, tunatarwa game da odar ka (${itemSummary}). Ragowar kuɗi shine ${formattedDue}${dueNote}. Da fatan za ka biya ta wannan hanyar Paystack domin tabbatar da rasit nan take: ${payLink} | Duba rasit: ${verifyLink}`;
      break;
    case "english":
    default:
      message = `Hi ${firstName}, friendly reminder for your order (${itemSummary}). Remaining balance: ${formattedDue}${dueNote}. Please settle via this verified Paystack link so your order clears automatically: ${payLink} | Live receipt: ${verifyLink}`;
      break;
  }

  const normalizedPhone = sanitizeWhatsappPhone(tx.customerPhone);
  const encodedText = encodeURIComponent(message);
  const whatsappUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;

  return { language, message, whatsappUrl };
}
