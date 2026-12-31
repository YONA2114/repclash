import { NextRequest, NextResponse } from "next/server";
import { isRoomCode, isUuid, sanitizeRoomCode } from "@/lib/security/validate";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ error: "Auth not configured" }, { status: 503 });
  }
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId || !isUuid(userId)) {
    return NextResponse.json({ error: "Sign in with Google to invite friends." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      roomCode?: string;
      toUserId?: string;
      categoryLabel?: string;
      mode?: string;
      maxPlayers?: number;
    };
    if (!isRoomCode(body.roomCode) || !isUuid(body.toUserId)) {
      return NextResponse.json({ error: "Invalid room code or recipient." }, { status: 400 });
    }
    if (body.toUserId === userId) {
      return NextResponse.json({ error: "Cannot invite yourself" }, { status: 400 });
    }

    const { data: rel } = await supabase
      .from("friendships")
      .select("id")
      .eq("status", "accepted")
      .or(
        `and(requester_id.eq.${userId},addressee_id.eq.${body.toUserId}),and(requester_id.eq.${body.toUserId},addressee_id.eq.${userId})`
      )
      .maybeSingle();

    if (!rel) {
      return NextResponse.json({ error: "You can only invite accepted friends." }, { status: 403 });
    }

    const { error } = await supabase.from("room_invites").insert({
      room_code: sanitizeRoomCode(body.roomCode),
      from_user_id: userId,
      to_user_id: body.toUserId,
      category_label: String(body.categoryLabel || "Random Pool").replace(/[^\w .-]/g, "").slice(0, 48),
      mode: String(body.mode || "blitz").replace(/[^a-z_]/gi, "").slice(0, 20),
      max_players: Math.max(2, Math.min(4, Math.round(body.maxPlayers ?? 4))),
      status: "pending",
      expires_at: new Date(Date.now() + 20 * 60_000).toISOString(),
    });

    if (error) {
      console.error(JSON.stringify({ event: "invite.create_failed", code: error.code }));
      return NextResponse.json({ error: "Unable to send invite right now." }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to send invite" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ error: "Auth not configured" }, { status: 503 });
  }
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId || !isUuid(userId)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      inviteId?: string;
      action?: "accept" | "dismiss" | "restore";
    };
    if (
      !isUuid(body.inviteId) ||
      (body.action !== "accept" && body.action !== "dismiss" && body.action !== "restore")
    ) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const status =
      body.action === "accept"
        ? "accepted"
        : body.action === "restore"
          ? "pending"
          : "dismissed";
    const { error } = await supabase
      .from("room_invites")
      .update({ status })
      .eq("id", body.inviteId)
      .eq("to_user_id", userId);

    if (error) {
      console.error(JSON.stringify({ event: "invite.update_failed", code: error.code }));
      return NextResponse.json({ error: "Unable to update invite right now." }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to update invite" }, { status: 500 });
  }
}
