import { connection, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/demo/mode";

/** Answers /api/profile-cache/check in the demo. */
export async function GET() {
  await connection();
  if (!isDemoMode) return NextResponse.json({ error: "not found" }, { status: 404 });
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ userId, newGamesCount: 0, capped: false, lastGameTimestamp: null });
}
