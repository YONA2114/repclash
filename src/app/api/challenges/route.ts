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
  return NextResponse.json({
    dateKey,
    weekKey,
    daily: getDailyChallenges(dateKey),
    weekly: getWeeklyChallenges(weekKey),
  });
}
