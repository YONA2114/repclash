import { NextRequest, NextResponse } from "next/server";
import { verifySvixWebhookSignature } from "@/lib/security/webhook";

/**
 * Signed Resend webhook receiver (delivery, bounce, complaint events).
 * Fails closed (503) when RESEND_WEBHOOK_SECRET isn't configured and rejects
 * unsigned, stale (>5m), or tampered payloads with 401.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Webhook signing secret is not configured." },
      { status: 503 }
    );
  }

  const rawBody = await req.text();
  const verification = verifySvixWebhookSignature({
    rawBody,
    headers: req.headers,
    secret,
  });

  if (!verification.valid) {
    console.warn(
      JSON.stringify({
        event: "webhook.signature_rejected",
        provider: "resend",
        reason: verification.reason,
        svixId: req.headers.get("svix-id") ?? null,
        ts: new Date().toISOString(),
      })
    );
    return NextResponse.json(
      { error: verification.reason || "Invalid webhook signature" },
      { status: 401 }
    );
  }

  let payload: { type?: string; data?: { email_id?: string; to?: string[] } } = {};
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const svixId = req.headers.get("svix-id") ?? "unknown";
  const eventType = String(payload.type || "unknown").slice(0, 80);

  console.info(
    JSON.stringify({
      event: "webhook.verified",
      provider: "resend",
      svixId,
      eventType,
      emailId: payload.data?.email_id ?? null,
      ts: new Date().toISOString(),
    })
  );

  return NextResponse.json({
    ok: true,
    verified: true,
    id: svixId,
    type: eventType,
  });
}
