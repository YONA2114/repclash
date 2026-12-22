export interface SendEmailResult {
  sent: boolean;
  configured: boolean;
  id?: string;
  error?: string;
}

export async function sendEmailViaResend(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return {
      sent: false,
      configured: false,
      error: "RESEND_API_KEY is not configured yet on Vercel.",
    };
  }

  const from = process.env.EMAIL_FROM || "REPCLASH <onboarding@resend.dev>";

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });

    const data = (await res.json()) as { id?: string; message?: string };
    if (!res.ok) {
      return {
        sent: false,
        configured: true,
        error: data.message || `Email provider returned HTTP ${res.status}`,
      };
    }

    return {
      sent: true,
      configured: true,
      id: data.id,
    };
  } catch (err) {
    return {
      sent: false,
      configured: true,
      error: err instanceof Error ? err.message : "Failed to reach email API",
    };
  }
}
