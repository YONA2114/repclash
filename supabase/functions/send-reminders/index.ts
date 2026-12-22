import { createClient } from "jsr:@supabase/supabase-js@2";

const APP_URL = Deno.env.get("APP_URL") || "https://repclash-eight.vercel.app";
const EMAIL_FROM =
  Deno.env.get("EMAIL_FROM") || "REPCLASH <onboarding@resend.dev>";

function getSecretKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed.default) return parsed.default;
    } catch {
      // fall back to legacy service role env var
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST" && req.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
    });
  }

  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) {
    return new Response(
      JSON.stringify({
        ok: false,
        configured: false,
        message:
          "Add RESEND_API_KEY to Supabase Edge Function Secrets to deliver emails.",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const secretKey = getSecretKey();
  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false },
  });

  const today = new Date().toISOString().slice(0, 10);

  const [{ data: profiles, error }, { data: rankings }] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "user_id, display_name, email, coins, elo, streak_days, last_active_date, email_notifications_enabled, notify_streak_risk, notify_daily_events, notify_missed_points, daily_progress, last_daily_email_date"
      )
      .eq("email_notifications_enabled", true)
      .not("email", "is", null),
    supabase
      .from("leaderboard_entries")
      .select("user_id")
      .order("elo", { ascending: false })
      .order("total_reps", { ascending: false })
      .order("updated_at", { ascending: true }),
  ]);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  let sent = 0;
  let skipped = 0;

  for (const p of profiles ?? []) {
    if (!p.email || p.last_daily_email_date === today) {
      skipped++;
      continue;
    }

    const rankIdx = (rankings ?? []).findIndex(
      (r: { user_id: string }) => r.user_id === p.user_id
    );
    const rankText = rankIdx >= 0 ? `#${rankIdx + 1}` : "Unranked";
    const dailyMap = (p.daily_progress ?? {}) as Record<
      string,
      { claimed?: boolean }
    >;
    const unclaimedCount = Math.max(
      0,
      5 - Object.values(dailyMap).filter((v) => v?.claimed).length
    );

    let kind: "streak_risk" | "missed_points" | "daily_event" = "daily_event";
    let subject = `REPCLASH Event Alert — Climb from ${rankText} today`;
    let body = `Today's daily squat, sit-up, and Hybrid missions are live. You currently hold Global Rank ${rankText} with ${p.elo} ELO.`;

    if (p.notify_streak_risk && p.last_active_date !== today) {
      kind = "streak_risk";
      subject =
        p.streak_days > 0
          ? `Your ${p.streak_days}-day REPCLASH streak is at risk!`
          : `Start your REPCLASH streak before midnight!`;
      body = `Log one squat or sit-up set today to protect your streak multiplier and earn daily RepCoins.`;
    } else if (p.notify_missed_points && unclaimedCount > 0) {
      kind = "missed_points";
      subject = `You have ${unclaimedCount} daily REPCLASH reward(s) waiting!`;
      body = `Don't miss out on today's RepCoins and XP before midnight reset. Open REPCLASH Challenges to claim them.`;
    } else if (!p.notify_daily_events) {
      skipped++;
      continue;
    }

    const html = `<div style="background:#09090b;color:#f5f5f7;font-family:Arial,sans-serif;padding:28px;border-radius:16px;"><h2 style="color:#c8ff00;margin:0 0 8px;">REPCLASH</h2><h1 style="margin:0 0 12px;font-size:24px;">${subject}</h1><p style="color:#a1a1aa;font-size:14px;line-height:1.5;">Hey ${p.display_name || "Athlete"}, ${body}</p><p style="font-size:13px;color:#e4e4e7;">Streak: <b>${p.streak_days}d</b> · RepCoins: <b>${p.coins}</b> · ELO: <b>${p.elo}</b> · Global Rank: <b>${rankText}</b></p><a href="${APP_URL}/arena" style="display:inline-block;margin-top:12px;padding:12px 20px;background:#c8ff00;color:#09090b;text-decoration:none;font-weight:800;border-radius:10px;">Open REPCLASH</a></div>`;

    const mailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: EMAIL_FROM, to: [p.email], subject, html }),
    });

    const ok = mailRes.ok;
    await supabase.from("notification_logs").insert({
      user_id: p.user_id,
      kind,
      date_key: today,
      subject,
      status: ok ? "sent" : "failed",
    });

    if (ok) {
      await supabase
        .from("profiles")
        .update({ last_daily_email_date: today })
        .eq("user_id", p.user_id);
      sent++;
    }
  }

  return new Response(JSON.stringify({ ok: true, sent, skipped }), {
    headers: { "Content-Type": "application/json" },
  });
});
