import crypto from "node:crypto";

export interface WebhookVerifyResult {
  valid: boolean;
  reason?: string;
}

const DEFAULT_TOLERANCE_SEC = 300; // 5-minute replay window

/**
 * Verifies Svix / Resend HMAC-SHA256 webhook signatures using constant-time comparison.
 * Expected headers: `svix-id`, `svix-timestamp`, `svix-signature`.
 * Secret format: `whsec_<base64>` (or raw string secret).
 */
export function verifySvixWebhookSignature(params: {
  rawBody: string;
  headers: Headers;
  secret: string;
  toleranceSec?: number;
  nowMs?: number;
}): WebhookVerifyResult {
  const { rawBody, headers, secret, toleranceSec = DEFAULT_TOLERANCE_SEC, nowMs = Date.now() } = params;

  const svixId = headers.get("svix-id");
  const svixTimestamp = headers.get("svix-timestamp");
  const svixSignature = headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    return { valid: false, reason: "Missing required svix signature headers" };
  }

  const tsSec = Number(svixTimestamp);
  if (!Number.isFinite(tsSec)) {
    return { valid: false, reason: "Invalid svix-timestamp header" };
  }

  const ageSec = Math.abs(Math.floor(nowMs / 1000) - tsSec);
  if (ageSec > toleranceSec) {
    return { valid: false, reason: "Webhook timestamp outside replay window" };
  }

  const keyBytes = secret.startsWith("whsec_")
    ? Buffer.from(secret.slice("whsec_".length), "base64")
    : Buffer.from(secret, "utf8");

  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const expectedBase64 = crypto
    .createHmac("sha256", keyBytes)
    .update(signedContent, "utf8")
    .digest("base64");
  const expectedBuf = Buffer.from(expectedBase64, "utf8");

  const candidates = svixSignature
    .split(" ")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1,"))
    .map((part) => part.slice(3));

  if (candidates.length === 0) {
    return { valid: false, reason: "No v1 signature found" };
  }

  for (const sig of candidates) {
    const sigBuf = Buffer.from(sig, "utf8");
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return { valid: true };
    }
  }

  return { valid: false, reason: "Signature mismatch" };
}
