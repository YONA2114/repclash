import { NextRequest, NextResponse } from "next/server";
import { getFriendCode, getRankInfo } from "@/lib/catalog";
import { isUuid, sanitizeSearchQuery } from "@/lib/security/validate";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";
import type { BattleModeId, FriendRecord, RoomInviteRecord } from "@/types/game";

interface LeaderboardRow {
  user_id: string;
  name: string;
  friend_code: string | null;
  avatar_color: string;
  avatar_url: string | null;
  title: string;
  elo: number;
  wins: number;
  matches: number;
  total_reps: number;
}

export async function GET(req: NextRequest) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({
      authenticated: false,
      friends: [],
      incoming: [],
      outgoing: [],
      invites: [],
      searchResults: [],
    });
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId || !isUuid(userId)) {
    return NextResponse.json({
      authenticated: false,
      friends: [],
      incoming: [],
      outgoing: [],
      invites: [],
      searchResults: [],
    });
  }

  const myFriendCode = getFriendCode(userId);
  const q = sanitizeSearchQuery(req.nextUrl.searchParams.get("q") ?? "");

  const [{ data: rels }, { data: inviteRows }] = await Promise.all([
    supabase
      .from("friendships")
      .select("id, requester_id, addressee_id, status")
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
      .neq("status", "declined"),
    supabase
      .from("room_invites")
      .select("id, room_code, from_user_id, category_label, mode, max_players, created_at, expires_at")
      .eq("to_user_id", userId)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  const relList = rels ?? [];
  const otherUserIds = new Set<string>();
  for (const r of relList) {
    otherUserIds.add(r.requester_id === userId ? r.addressee_id : r.requester_id);
  }
  for (const inv of inviteRows ?? []) {
    otherUserIds.add(inv.from_user_id);
  }

  const lbMap = new Map<string, LeaderboardRow>();
  if (otherUserIds.size > 0) {
    const { data: lbRows } = await supabase
      .from("leaderboard_entries")
      .select("user_id, name, friend_code, avatar_color, avatar_url, title, elo, wins, matches, total_reps")
      .in("user_id", Array.from(otherUserIds));
    for (const row of (lbRows as LeaderboardRow[]) ?? []) {
      lbMap.set(row.user_id, row);
    }
  }

  const toFriend = (
    friendshipId: string,
    otherId: string,
    status: "pending" | "accepted",
    direction: "incoming" | "outgoing" | "mutual"
  ): FriendRecord => {
    const row = lbMap.get(otherId);
    const elo = row?.elo ?? 1000;
    return {
      friendshipId,
      userId: otherId,
      name: row?.name ?? "Athlete",
      friendCode: row?.friend_code ?? getFriendCode(otherId),
      avatarUrl: row?.avatar_url ?? null,
      avatarColor: row?.avatar_color ?? "#C8FF00",
      title: row?.title ?? "Arena Challenger",
      elo,
      tier: getRankInfo(elo).tier,
      wins: row?.wins ?? 0,
      matches: row?.matches ?? 0,
      totalReps: row?.total_reps ?? 0,
      status,
      direction,
    };
  };

  const friends: FriendRecord[] = [];
  const incoming: FriendRecord[] = [];
  const outgoing: FriendRecord[] = [];

  for (const r of relList) {
    const otherId = r.requester_id === userId ? r.addressee_id : r.requester_id;
    if (r.status === "accepted") {
      friends.push(toFriend(r.id, otherId, "accepted", "mutual"));
    } else if (r.addressee_id === userId) {
      incoming.push(toFriend(r.id, otherId, "pending", "incoming"));
    } else {
      outgoing.push(toFriend(r.id, otherId, "pending", "outgoing"));
    }
  }

  const invites: RoomInviteRecord[] = (inviteRows ?? []).map((inv) => {
    const sender = lbMap.get(inv.from_user_id);
    return {
      id: inv.id,
      roomCode: inv.room_code,
      fromUserId: inv.from_user_id,
      fromName: sender?.name ?? "Friend",
      fromAvatarColor: sender?.avatar_color ?? "#C8FF00",
      fromAvatarUrl: sender?.avatar_url ?? null,
      categoryLabel: inv.category_label,
      mode: (inv.mode as BattleModeId) || "blitz",
      maxPlayers: inv.max_players ?? 4,
      createdAt: inv.created_at,
      expiresAt: inv.expires_at,
    };
  });

  // Search players safely with strictly sanitized alphanumeric terms (zero emails exposed)
  let searchResults: {
    userId: string;
    name: string;
    friendCode: string;
    avatarUrl: string | null;
    avatarColor: string;
    title: string;
    elo: number;
    tier: string;
    relation: "none" | "friend" | "incoming" | "outgoing";
  }[] = [];

  if (q.length >= 2) {
    const upper = q.toUpperCase().startsWith("RC-")
      ? q.toUpperCase()
      : `RC-${q.toUpperCase()}`;
    const { data: matches } = await supabase
      .from("leaderboard_entries")
      .select("user_id, name, friend_code, avatar_color, avatar_url, title, elo, wins, matches, total_reps")
      .neq("user_id", userId)
      .or(`friend_code.ilike.%${q}%,friend_code.eq.${upper},name.ilike.%${q}%`)
      .limit(12);

    const friendSet = new Set(friends.map((f) => f.userId));
    const incSet = new Set(incoming.map((f) => f.userId));
    const outSet = new Set(outgoing.map((f) => f.userId));

    searchResults = ((matches as LeaderboardRow[]) ?? []).map((row) => ({
      userId: row.user_id,
      name: row.name,
      friendCode: row.friend_code ?? getFriendCode(row.user_id),
      avatarUrl: row.avatar_url,
      avatarColor: row.avatar_color,
      title: row.title,
      elo: row.elo,
      tier: getRankInfo(row.elo).tier,
      relation: friendSet.has(row.user_id)
        ? "friend"
        : incSet.has(row.user_id)
          ? "incoming"
          : outSet.has(row.user_id)
            ? "outgoing"
            : "none",
    }));
  }

  return NextResponse.json({
    authenticated: true,
    friendCode: myFriendCode,
    friends,
    incoming,
    outgoing,
    invites,
    searchResults,
  });
}

export async function POST(req: NextRequest) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ error: "Auth not configured" }, { status: 503 });
  }
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId || !isUuid(userId)) {
    return NextResponse.json({ error: "Sign in with Google to add friends." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { targetUserId?: string; friendCodeOrName?: string };
    let targetId = "";

    if (body.targetUserId) {
      if (!isUuid(body.targetUserId)) {
        return NextResponse.json({ error: "Invalid player ID." }, { status: 400 });
      }
      targetId = body.targetUserId;
    } else if (body.friendCodeOrName) {
      const clean = sanitizeSearchQuery(body.friendCodeOrName);
      if (clean.length < 2) {
        return NextResponse.json(
          { error: "Enter at least 2 letters/numbers or a Friend Code." },
          { status: 400 }
        );
      }
      const upper = clean.toUpperCase();
      const withPrefix = upper.startsWith("RC-") ? upper : `RC-${upper}`;
      const { data: found } = await supabase
        .from("leaderboard_entries")
        .select("user_id")
        .or(`friend_code.eq.${upper},friend_code.eq.${withPrefix},name.ilike.${clean}`)
        .limit(1)
        .maybeSingle();
      targetId = found?.user_id ?? "";
    }

    if (!targetId || !isUuid(targetId)) {
      return NextResponse.json(
        { error: "Athlete not found. Ask them to sign in with Google once and share their Friend Code." },
        { status: 404 }
      );
    }
    if (targetId === userId) {
      return NextResponse.json({ error: "You can't add yourself as a friend." }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from("friendships")
      .select("id, status, requester_id, addressee_id")
      .or(
        `and(requester_id.eq.${userId},addressee_id.eq.${targetId}),and(requester_id.eq.${targetId},addressee_id.eq.${userId})`
      )
      .maybeSingle();

    if (existing) {
      if (existing.status === "accepted") {
        return NextResponse.json({ ok: true, message: "Already friends!" });
      }
      if (existing.status === "pending" && existing.addressee_id === userId) {
        await supabase
          .from("friendships")
          .update({ status: "accepted", updated_at: new Date().toISOString() })
          .eq("id", existing.id);
        return NextResponse.json({ ok: true, message: "Friend request accepted!" });
      }
      if (existing.status === "pending") {
        return NextResponse.json({ ok: true, message: "Request already sent." });
      }
      await supabase.from("friendships").delete().eq("id", existing.id);
    }

    const { error } = await supabase.from("friendships").insert({
      requester_id: userId,
      addressee_id: targetId,
      status: "pending",
    });

    if (error) {
      console.error(JSON.stringify({ event: "friends.create_failed", code: error.code }));
      return NextResponse.json({ error: "Unable to send friend request right now." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, message: "Friend request sent!" });
  } catch {
    return NextResponse.json({ error: "Failed to send friend request" }, { status: 500 });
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
      friendshipId?: string;
      action?: "accept" | "decline";
    };
    if (!isUuid(body.friendshipId) || (body.action !== "accept" && body.action !== "decline")) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const nextStatus = body.action === "accept" ? "accepted" : "declined";
    const { error } = await supabase
      .from("friendships")
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq("id", body.friendshipId)
      .eq("addressee_id", userId);

    if (error) {
      console.error(JSON.stringify({ event: "friends.update_failed", code: error.code }));
      return NextResponse.json({ error: "Unable to update friend request." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, status: nextStatus });
  } catch {
    return NextResponse.json({ error: "Failed to update request" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ error: "Auth not configured" }, { status: 503 });
  }
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId || !isUuid(userId)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid friendship id" }, { status: 400 });
  }
  const { error } = await supabase
    .from("friendships")
    .delete()
    .eq("id", id)
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);
  if (error) {
    console.error(JSON.stringify({ event: "friends.delete_failed", code: error.code }));
    return NextResponse.json({ error: "Unable to remove friend right now." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
