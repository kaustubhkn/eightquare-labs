import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/demo/mode";
import { prisma } from "@/lib/prisma";

/** Answers /api/sync in the demo, where there is no Lichess account to read. */
export async function POST() {
  if (!isDemoMode) return NextResponse.json({ error: "not found" }, { status: 404 });
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const totalGames = await prisma.game.count({ where: { userId } });
  return NextResponse.json({ synced: 0, totalGames, lastSyncedAt: new Date().toISOString(), historyBackfillComplete: true, skipped: false });
}
