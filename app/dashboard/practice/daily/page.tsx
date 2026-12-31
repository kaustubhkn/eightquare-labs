import type { Metadata } from "next";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import { Suspense } from "react";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { getDailyPuzzle } from "@/lib/puzzle/getDailyPuzzle";
import DailyPuzzle from "@/components/dashboard/DailyPuzzle";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";

export const metadata: Metadata = { title: "Daily puzzle" };

export default function PracticeDailyPage() {
  return <Suspense fallback={<DashboardPageFallback />}><DailyPageContent /></Suspense>;
}

async function DailyPageContent() {
  const userId = getSessionUserId(await auth());
  const source = await resolveSourceFilter();
  if (!userId) return <p className="text-sm text-ink-2">Sign in to see your daily puzzle.</p>;
  const snapshot = await getDailyPuzzle(userId, source);
  return <div className="space-y-6">
    <PageHeader title="Daily puzzle" description="One of your own mistakes. Find the move you should have played." />
    {!snapshot.trackingAvailable ? <Card role="status" className="bg-warn-wash text-sm text-warn">Daily Puzzle is temporarily unavailable because the database is missing its practice-tracking tables. Apply the pending Prisma migrations to enable puzzle and resolution tracking.</Card> : snapshot.puzzle ? <DailyPuzzle key={`${snapshot.puzzle.gameId}:${snapshot.puzzle.ply}`} puzzle={snapshot.puzzle} /> : <Card variant="dashed" className="text-xs text-ink-3">Nothing to solve today. Every flagged position has been played through.</Card>}
  </div>;
}
