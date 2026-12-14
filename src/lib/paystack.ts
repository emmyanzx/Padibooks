import crypto from "node:crypto";

const DEMO_HMAC_SECRET = "padibooks_demo_paystack_hmac_secret_v1";

export function getPaystackSecret(): { secret: string; mode: "live_test" | "demo_hmac" } {
  const envKey = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (envKey && envKey.length >= 16) {
    return { secret: envKey, mode: "live_test" };
  }
  return { secret: DEMO_HMAC_SECRET, mode: "demo_hmac" };
}

export function signPaystackPayload(rawBody: string, secret: string): string {
  return crypto.createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");
}

/**
 * Constant-time HMAC-SHA512 verification matching Paystack's `x-paystack-signature` spec.
 */
export function verifyPaystackSignature(
  rawBody: string,
  signature: string | null | undefined,
  secret: string,
): boolean {
  if (!signature || !secret) return false;
  const expected = signPaystackPayload(rawBody, secret);
  const sigBuf = Buffer.from(signature.trim(), "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function initializePaystackCheckout(input: {
  reference: string;
  amountNaira: number;
  email: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}): Promise<{ authorizationUrl: string; mode: "live_test" | "demo_hmac" }> {
  const { secret, mode } = getPaystackSecret();
  if (mode === "demo_hmac" || input.amountNaira <= 0) {
    return {
      authorizationUrl: input.callbackUrl,
      mode: "demo_hmac",
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        email: input.email,
        amount: Math.round(input.amountNaira * 100), // kobo
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: input.metadata ?? {},
      }),
    });
    clearTimeout(timeout);

    if (res.ok) {
      const json = (await res.json()) as {
        status?: boolean;
        data?: { authorization_url?: string };
      };
      if (json.status && json.data?.authorization_url) {
        return { authorizationUrl: json.data.authorization_url, mode: "live_test" };
      }
    }
  } catch {
    // Gracefully fall back to verification link if Paystack test API is unreachable
  }

  return {
    authorizationUrl: input.callbackUrl,
    mode: "demo_hmac",
  };
}
