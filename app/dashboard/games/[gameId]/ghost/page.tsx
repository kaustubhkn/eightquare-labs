import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { getGhostMoment } from "@/lib/ghost/getGhostMoment";
import GhostReplay from "@/components/board/GhostReplay";
import { getNearMisses } from "@/lib/ghost/getNearMisses";
import GameFallback from "@/components/dashboard/GameFallback";
import Button from "@/components/ui/Button";
import PageHeader from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Worst moment" };

type GhostReplayPageProps = { params: Promise<{ gameId: string }>; searchParams: Promise<{ ply?: string }> };

export default function GhostReplayPage(props: GhostReplayPageProps) {
  return <Suspense fallback={<GameFallback />}><GhostReplayPageContent {...props} /></Suspense>;
}

async function GhostReplayPageContent({ params, searchParams }: GhostReplayPageProps) {
  const [{ gameId }, query, session] = await Promise.all([params, searchParams, auth()]);
  const userId = getSessionUserId(session);
  if (!userId) notFound();
  // Absent means the game's worst flag. A supplied but invalid ply is a
  // bad target and must not silently fall back to a different position.
  let requestedPly: number | undefined;
  if (query.ply !== undefined) {
    if (!/^\d+$/.test(query.ply) || Number(query.ply) >= 600) notFound();
    requestedPly = Number.parseInt(query.ply, 10);
  }
  const [moment, nearMisses] = await Promise.all([
    getGhostMoment(userId, gameId, requestedPly),
    getNearMisses(userId),
  ]);
  if (!moment) notFound();

  return <div className="space-y-6">
    <PageHeader title="The moment it went wrong" description={`Move ${Math.floor(moment.ply / 2) + 1} against ${moment.opponentUsername}${moment.cpLoss === null ? "" : `. It cost you ${(moment.cpLoss / 100).toFixed(1)} pawns`}.`} aside={<Button href={`/dashboard/games/${encodeURIComponent(gameId)}?ply=${moment.ply}`}>Full game</Button>} />
    <div className="max-w-3xl"><GhostReplay key={`${moment.gameId}:${moment.ply}`} moment={moment} nearMisses={nearMisses} /></div>
  </div>;
}
