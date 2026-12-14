/**
 * Deterministic Naira shorthand normalizer and formatter.
 * Handles Nigerian SME expressions like "280k", "1.5m", "₦45,000",
 * "280 thousand", "NGN 130,000", and "zero".
 */

export function parseNairaAmount(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 0) return null;
    return Math.round(input);
  }

  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/^(?:₦|ngn|naira)\s*/i, "")
    .replace(/\s*(?:naira|ngn)$/i, "")
    .replace(/,/g, "")
    .trim();

  if (!cleaned) return null;
  if (cleaned === "zero" || cleaned === "none" || cleaned === "nothing") return 0;
  if (cleaned.startsWith("-")) return null;

  const multiplierMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*(k|thousand|m|million|b|billion)?$/i);
  if (!multiplierMatch) return null;

  const base = Number(multiplierMatch[1]);
  if (!Number.isFinite(base) || base < 0) return null;

  const unit = multiplierMatch[2]?.toLowerCase();
  let multiplier = 1;
  if (unit === "k" || unit === "thousand") multiplier = 1_000;
  else if (unit === "m" || unit === "million") multiplier = 1_000_000;
  else if (unit === "b" || unit === "billion") multiplier = 1_000_000_000;

  return Math.round(base * multiplier);
}

export function formatNaira(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? "-" : "";
  return `${sign}₦${Math.abs(safe).toLocaleString("en-NG")}`;
}

/**
 * Extracts all recognizable Naira money mentions from free-form Pidgin/English text,
 * preserving their order of appearance (useful for fallback parsing & trace display).
 */
export function extractNairaMentions(text: string): Array<{ raw: string; amount: number }> {
  const regex = /(?:₦|ngn\s*)?\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k|thousand|m|million)\b|(?:₦|ngn\s*)(\d+(?:,\d{3})+(?:\.\d+)?)\b|₦\s*(\d+(?:\.\d+)?)\b/gi;
  const results: Array<{ raw: string; amount: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const raw = match[0].trim();
    const amount = parseNairaAmount(raw);
    if (amount !== null) {
      results.push({ raw, amount });
    }
  }
  return results;
}
