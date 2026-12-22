import { NextRequest, NextResponse } from "next/server";
import { getLeaderboardEntries, upsertLeaderboardEntry } from "@/lib/server/store";

export async function GET() {
  const entries = await getLeaderboardEntries();
  return NextResponse.json({ entries });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      playerId?: string;
      name?: string;
      avatarColor?: string;
      title?: string;
      elo?: number;
      wins?: number;
      matches?: number;
      totalSquats?: number;
      totalSitups?: number;
      totalReps?: number;
      verifiedCamera?: boolean;
    };
    if (!body.playerId || !body.name) {
      return NextResponse.json({ error: "Missing player info" }, { status: 400 });
    }
    const entries = await upsertLeaderboardEntry({
      playerId: body.playerId.slice(0, 48),
      name: body.name.trim().slice(0, 22),
      avatarColor: body.avatarColor || "#C8FF00",
      title: (body.title || "Arena Challenger").slice(0, 28),
      elo: Math.max(400, Math.min(3500, Math.round(body.elo ?? 1120))),
      wins: Math.max(0, Math.round(body.wins ?? 0)),
      matches: Math.max(0, Math.round(body.matches ?? 0)),
      totalSquats: Math.max(0, Math.round(body.totalSquats ?? 0)),
      totalSitups: Math.max(0, Math.round(body.totalSitups ?? 0)),
      totalReps: Math.max(0, Math.round(body.totalReps ?? 0)),
      verifiedCamera: Boolean(body.verifiedCamera),
    });
    return NextResponse.json({ entries });
  } catch {
    return NextResponse.json({ error: "Failed to update leaderboard" }, { status: 500 });
  }
}
