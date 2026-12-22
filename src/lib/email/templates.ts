export interface ReminderEmailData {
  name: string;
  streakDays: number;
  coins: number;
  elo: number;
  globalRank: number | null;
  unclaimedQuests: number;
  potentialCoins: number;
  potentialXp: number;
  kind: "streak_risk" | "daily_event" | "missed_points" | "test";
  appUrl: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function buildReminderEmail(data: ReminderEmailData): {
  subject: string;
  html: string;
  text: string;
} {
  const safeName = escapeHtml(data.name || "Athlete");
  const rankLabel = data.globalRank ? `Global Rank #${data.globalRank}` : "Unranked";

  let subject = `REPCLASH: Don't miss today's arena points, ${data.name}!`;
  let badge = "DAILY CHECK-IN";
  let headline = `Keep Your ${data.streakDays > 0 ? `${data.streakDays}-Day ` : ""}Streak Alive`;
  let bodyLine =
    "One quick squat or sit-up set before midnight locks in your daily streak bonus, XP, and Global Rank position.";
  let ctaLabel = "Jump Into The Arena";
  let ctaHref = `${data.appUrl}/arena`;

  if (data.kind === "streak_risk") {
    subject =
      data.streakDays > 0
        ? `Your ${data.streakDays}-day REPCLASH streak expires at midnight!`
        : `Start your REPCLASH streak today — climb from ${rankLabel}!`;
    badge = "STREAK AT RISK";
    headline =
      data.streakDays > 0
        ? `${data.streakDays}-Day Streak Expiring Soon`
        : "Start Your Streak Before Midnight";
    bodyLine =
      "Log even a single verified squat or sit-up battle today so you don't lose your streak multiplier and Day 7 bonus chest.";
  } else if (data.kind === "missed_points") {
    subject = `You have ${data.potentialCoins} RepCoins & ${data.potentialXp} XP waiting on REPCLASH`;
    badge = "MISSED POINTS";
    headline = `${data.potentialCoins} RepCoins Up For Grabs`;
    bodyLine =
      data.unclaimedQuests > 0
        ? `You have ${data.unclaimedQuests} completed or active daily mission(s) ready before the midnight reset. Claim your points now!`
        : `Complete today's daily missions to earn up to +${data.potentialCoins} RepCoins and +${data.potentialXp} XP before midnight.`;
    ctaLabel = "Claim Daily Rewards";
    ctaHref = `${data.appUrl}/challenges`;
  } else if (data.kind === "daily_event") {
    subject = `Live Arena Event — Climb past ${rankLabel} on REPCLASH`;
    badge = "EVENT ALERT";
    headline = "Daily Missions & Global Event Live";
    bodyLine =
      "Today's rotating squat, sit-up, and Hybrid Iron Circuit challenges have reset. Compete live worldwide to rise on the Google-verified Global Leaderboard.";
    ctaLabel = "View Global Rankings";
    ctaHref = `${data.appUrl}/leaderboard`;
  } else {
    subject = `REPCLASH Test Alert — Email Notifications Active!`;
    badge = "TEST NOTIFICATION";
    headline = "Your Streak & Event Emails Work";
    bodyLine =
      "You'll receive alerts here whenever your streak is at risk, new daily/weekly events go live, or unclaimed RepCoins are expiring before midnight.";
  }

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#09090b;font-family:Inter,Arial,sans-serif;color:#f5f5f7;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#09090b;padding:32px 16px;">
      <tr>
        <td align="center">
          <table width="100%" style="max-width:560px;background:#111114;border:1px solid #27272a;border-radius:20px;overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 8px 28px;">
                <div style="font-size:20px;font-weight:900;letter-spacing:1px;color:#ffffff;">
                  REP<span style="color:#c8ff00;">CLASH</span>
                </div>
                <div style="display:inline-block;margin-top:18px;padding:4px 10px;border-radius:999px;background:#c8ff001a;border:1px solid #c8ff0055;color:#c8ff00;font-size:11px;font-weight:700;letter-spacing:1.4px;">
                  ${badge}
                </div>
                <h1 style="margin:14px 0 8px 0;font-size:28px;line-height:1.1;color:#ffffff;font-weight:800;">
                  ${headline}
                </h1>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#a1a1aa;">
                  Hey ${safeName}, ${escapeHtml(bodyLine)}
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 28px;">
                <table width="100%" cellpadding="0" cellspacing="0" style="background:#09090b;border:1px solid #27272a;border-radius:14px;">
                  <tr>
                    <td align="center" style="padding:14px 8px;border-right:1px solid #27272a;">
                      <div style="font-size:18px;font-weight:800;color:#ff5a36;">${data.streakDays}d</div>
                      <div style="font-size:10px;color:#71717a;text-transform:uppercase;letter-spacing:1px;">Streak</div>
                    </td>
                    <td align="center" style="padding:14px 8px;border-right:1px solid #27272a;">
                      <div style="font-size:18px;font-weight:800;color:#facc15;">${data.coins}</div>
                      <div style="font-size:10px;color:#71717a;text-transform:uppercase;letter-spacing:1px;">RepCoins</div>
                    </td>
                    <td align="center" style="padding:14px 8px;border-right:1px solid #27272a;">
                      <div style="font-size:18px;font-weight:800;color:#00d8ff;">${data.elo}</div>
                      <div style="font-size:10px;color:#71717a;text-transform:uppercase;letter-spacing:1px;">ELO</div>
                    </td>
                    <td align="center" style="padding:14px 8px;">
                      <div style="font-size:18px;font-weight:800;color:#c8ff00;">${data.globalRank ? `#${data.globalRank}` : "—"}</div>
                      <div style="font-size:10px;color:#71717a;text-transform:uppercase;letter-spacing:1px;">Global Rank</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:0 28px 28px 28px;">
                <a href="${ctaHref}" style="display:inline-block;background:#c8ff00;color:#09090b;text-decoration:none;font-weight:800;font-size:13px;letter-spacing:0.8px;text-transform:uppercase;padding:13px 24px;border-radius:12px;">
                  ${ctaLabel} →
                </a>
                <p style="margin:22px 0 0 0;font-size:11px;color:#71717a;line-height:1.5;">
                  You received this email because notifications are enabled on your REPCLASH Google account.
                  Turn off reminders anytime inside your <a href="${data.appUrl}/challenges" style="color:#a1a1aa;">REPCLASH account settings</a>.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = `REPCLASH — ${headline}\n\nHey ${data.name},\n${bodyLine}\n\nStreak: ${data.streakDays}d | RepCoins: ${data.coins} | ELO: ${data.elo} | ${rankLabel}\n\n${ctaLabel}: ${ctaHref}`;

  return { subject, html, text };
}
