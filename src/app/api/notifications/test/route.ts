import { NextRequest, NextResponse } from "next/server";
import { getDailyChallenges, getTodayKey } from "@/lib/challenges";
import { sendEmailViaResend } from "@/lib/email/send";
import { buildReminderEmail } from "@/lib/email/templates";
import { checkRateLimit } from "@/lib/security/rateLimit";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ error: "Auth not configured" }, { status: 503 });
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) {
    return NextResponse.json({ error: "Sign in with Google first" }, { status: 401 });
  }

  // Per-user cooldown to prevent email spam / quota exhaustion
  const rl = checkRateLimit(`email_user:${userId}`, 5, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many test emails sent recently. Try again in a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const { data: userData } = await supabase.auth.getUser();
  const email = userData.user?.email;
  if (!email) {
    return NextResponse.json({ error: "No email found on account" }, { status: 400 });
  }

  type ReminderKind = "streak_risk" | "daily_event" | "missed_points" | "test";
  let kind: ReminderKind = "test";
  try {
    const body = (await req.json()) as { kind?: string };
    if (
      body.kind === "streak_risk" ||
      body.kind === "daily_event" ||
      body.kind === "missed_points" ||
      body.kind === "test"
    ) {
      kind = body.kind;
    }
  } catch {
    // default to test
  }

  const [{ data: profileRow }, { data: ranks }] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, streak_days, coins, elo, daily_progress")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("leaderboard_entries")
      .select("user_id")
      .order("elo", { ascending: false })
      .order("total_reps", { ascending: false }),
  ]);

  const rankIdx = ranks?.findIndex((r) => r.user_id === userId) ?? -1;
  const dailyDefs = getDailyChallenges(getTodayKey());
  const progress = (profileRow?.daily_progress ?? {}) as Record<
    string,
    { current?: number; claimed?: boolean }
  >;
  let unclaimedQuests = 0;
  let potentialCoins = 0;
  let potentialXp = 0;
  for (const d of dailyDefs) {
    if (!progress[d.id]?.claimed) {
      unclaimedQuests += 1;
      potentialCoins += d.rewardCoins;
      potentialXp += d.rewardXp;
    }
  }

  const origin =
    process.env.NEXT_PUBLIC_APP_URL ||
    req.nextUrl.origin ||
    "https://repclash-eight.vercel.app";

  const built = buildReminderEmail({
    name: profileRow?.display_name || userData.user?.user_metadata?.full_name || "Athlete",
    streakDays: profileRow?.streak_days ?? 0,
    coins: profileRow?.coins ?? 0,
    elo: profileRow?.elo ?? 1000,
    globalRank: rankIdx >= 0 ? rankIdx + 1 : null,
    unclaimedQuests,
    potentialCoins,
    potentialXp,
    kind,
    appUrl: origin,
  });

  const sendResult = await sendEmailViaResend({
    to: email,
    subject: built.subject,
    html: built.html,
    text: built.text,
  });

  await supabase.from("notification_logs").insert({
    user_id: userId,
    kind,
    date_key: getTodayKey(),
    subject: built.subject,
    status: sendResult.sent ? "sent" : sendResult.configured ? "failed" : "skipped",
    provider_id: sendResult.id ?? null,
  });

  if (!sendResult.configured) {
    return NextResponse.json(
      {
        sent: false,
        configured: false,
        message:
          "Email template & preferences saved! Add RESEND_API_KEY in Vercel to deliver live Gmail notifications.",
      },
      { status: 200 }
    );
  }

  if (!sendResult.sent) {
    return NextResponse.json(
      {
        sent: false,
        configured: true,
        error: sendResult.error || "Failed to send email",
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    sent: true,
    configured: true,
    to: email,
    message: `Sent reminder email to ${email}!`,
  });
}
