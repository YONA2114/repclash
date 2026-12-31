import { NextResponse } from "next/server";
import {
  getDailyChallenges,
  getTodayKey,
  getWeeklyChallenges,
  getWeekKey,
} from "@/lib/challenges";

export async function GET() {
  const dateKey = getTodayKey();
  const weekKey = getWeekKey();
  return NextResponse.json(
    {
      dateKey,
      weekKey,
      daily: getDailyChallenges(dateKey),
      weekly: getWeeklyChallenges(weekKey),
    },
    {
      headers: {
        "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
        "CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
