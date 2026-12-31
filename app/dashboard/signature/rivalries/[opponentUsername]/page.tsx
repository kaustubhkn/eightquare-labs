import type { Metadata } from "next";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { getRivalryDetail } from "@/lib/rivalries/getRivalryDetail";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import SectionHead from "@/components/ui/SectionHead";
import BlindSpotHeatmap from "@/components/dashboard/BlindSpotHeatmap";
import PositionSpar from "@/components/board/PositionSpar";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";

export const metadata: Metadata = { title: "Rivalry" };

type RivalryDetailPageProps = { params: Promise<{ opponentUsername: string }> };

export default function SignatureRivalryDetailPage(props: RivalryDetailPageProps) {
  return <Suspense fallback={<DashboardPageFallback />}><RivalryDetailPageContent {...props} /></Suspense>;
}

async function RivalryDetailPageContent({ params }: RivalryDetailPageProps) {
  const [{ opponentUsername }, session] = await Promise.all([params, auth()]);
  const userId = getSessionUserId(session);
  const source = await resolveSourceFilter();
  if (!userId) notFound();
  if (!/^[a-zA-Z0-9_-]{1,30}$/.test(opponentUsername)) notFound();
  const detail = await getRivalryDetail(userId, opponentUsername, source);
  if (!detail) notFound();

  return <div className="space-y-12">
    <PageHeader title={detail.opponentUsername} description={`Won ${detail.wins}, lost ${detail.losses}, drew ${detail.draws}.${detail.streak && detail.streak.count > 1 ? ` The last ${detail.streak.count} in a row were ${detail.streak.result === "loss" ? "losses" : detail.streak.result === "win" ? "wins" : "draws"}.` : ""}`} aside={<Button href="/dashboard/signature/rivalries" variant="ghost">All rivalries</Button>} />

    {detail.dangerMove && <section className="grid items-start gap-x-12 gap-y-5 wide:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] short:gap-x-6">
      <div className="space-y-4">
        <PositionSpar fen={detail.dangerMove.fen} humanColor={detail.dangerMove.playerColor} maiaRating={detail.dangerMove.maiaRating} humanRating={detail.dangerMove.humanRating} opponentUsername={detail.dangerMove.opponentUsername} effectiveRatingFires={detail.effectiveRatingFires} resolution={{ gameId: detail.dangerMove.gameId, ply: detail.dangerMove.ply }} />
      </div>
      <div>
        <h2 className="text-lg font-semibold">Your worst moment against them</h2>
        <p className="mt-1 text-sm text-ink-2">Play it again from here.{detail.effectiveRatingFires ? " You have played enough rated games for Maia to copy their style." : ""}</p>
      </div>
    </section>}

    {detail.openings.length > 0 && <section>
      <SectionHead title="Openings you play against them" />
      <ol className="mt-4 divide-y divide-line border-y border-line">
        {detail.openings.map((opening) => <li key={opening.eco ?? opening.name} className="flex min-h-12 items-center justify-between gap-4 text-sm"><span className="font-medium">{opening.name}</span><span className="text-ink-2">{opening.gamesPlayed} games, lost {Math.round(opening.lossRate * 100)}%</span></li>)}
      </ol>
    </section>}

    <section>
      <SectionHead title="Where your mistakes land">Squares your flagged moves went to in these games.</SectionHead>
      <div className="mt-5"><BlindSpotHeatmap data={detail.heatmap} /></div>
    </section>
  </div>;
}
