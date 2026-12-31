import type { Metadata } from "next";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import { gameSourceWhere } from "@/lib/dashboard/sourceFilter";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getGhostMoment } from "@/lib/ghost/getGhostMoment";
import { getSparQueue } from "@/lib/dashboard/getSparQueue";
import { getNearMisses } from "@/lib/ghost/getNearMisses";
import GhostReplay from "@/components/board/GhostReplay";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";

export const metadata: Metadata = { title: "Practice" };

const NEXT_UP = 5;

export default function PracticePage() {
  return <Suspense fallback={<DashboardPageFallback />}><DashboardPageContent /></Suspense>;
}

async function DashboardPageContent() {
  const session = await auth();
  const userId = getSessionUserId(session);
  const source = await resolveSourceFilter();
  if (!userId) return <p className="text-sm text-ink-2">Sign in to continue.</p>;

  const [recentGame, progress, nearMisses] = await Promise.all([
    prisma.game.findFirst({
      where: {
        ...gameSourceWhere(source),
        userId,
        OR: [
          { playerColor: "white", flags: { some: { color: "white" } } },
          { playerColor: "black", flags: { some: { color: "black" } } },
        ],
      },
      orderBy: [{ lichessCreatedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      select: { id: true },
    }),
    getSparQueue(userId, 8, source),
    getNearMisses(userId),
  ]);
  const moment = recentGame ? await getGhostMoment(userId, recentGame.id) : null;

  return <div className="space-y-8">
    <PageHeader title="Positions to play again" description="Each one is a move that cost you. Win or draw from here and it leaves the queue." aside={<Button href="/dashboard/practice/daily" size="md">Daily puzzle</Button>} />

    <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(17.5rem,1fr)]">
      {moment
        ? <GhostReplay key={`${moment.gameId}:${moment.ply}`} moment={moment} nearMisses={nearMisses} />
        : <div className="border-y border-line py-14">
          <h2 className="text-lg font-semibold">No flagged moves yet</h2>
          <p className="mt-1 text-sm text-ink-2">Sync your games and let the analysis finish. Your costliest moves will queue up here.</p>
          <Button href="/dashboard/account#game-sync" variant="primary" className="mt-5">Sync games</Button>
        </div>}

      <aside className="space-y-8 lg:sticky lg:top-6">
        <section>
          {progress.trackingAvailable ? <>
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-lg font-semibold">Played through</h2>
              <span className="notation">{progress.resolved} of {progress.flagged}</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-sm bg-ink/10" role="progressbar" aria-label="Flagged positions played through" aria-valuemin={0} aria-valuemax={Math.max(progress.flagged, 1)} aria-valuenow={progress.resolved}>
              <div className="grow-x h-full bg-baize" style={{ width: `${progress.flagged ? (progress.resolved / progress.flagged) * 100 : 0}%` }} />
            </div>
          </> : <>
            <h2 className="text-lg font-semibold">Progress is not being saved</h2>
            <p className="mt-2 text-sm text-warn">The database is missing its practice tables. Apply the pending Prisma migrations to turn progress back on. You can still play every position.</p>
          </>}
        </section>

        {progress.items.length > 0 && <section>
          <h2 className="text-lg font-semibold">Next up</h2>
          <ol className="mt-2 divide-y divide-line border-y border-line">
            {progress.items.slice(0, NEXT_UP).map((item) => <li key={`${item.gameId}:${item.ply}`}>
              <Link href={`/dashboard/games/${encodeURIComponent(item.gameId)}/ghost?ply=${item.ply}`} className="flex min-h-12 items-center gap-3 py-2 text-sm hover:bg-ink/[0.03]">
                <span aria-hidden="true" className={`h-3 w-2.5 shrink-0 [clip-path:polygon(0_0,100%_35%,20%_70%,20%_100%,0_100%)] ${item.severity === "high" ? "bg-flag" : item.severity === "medium" ? "bg-warn" : "bg-steel"}`} />
                <span className="min-w-0 flex-1">{queueLabel(item.summary)}<span className="sr-only">, {item.severity} severity</span></span>
              </Link>
            </li>)}
          </ol>
          {progress.total > NEXT_UP && <p className="mt-2 text-xs text-ink-3">{progress.total - NEXT_UP} more after these.</p>}
        </section>}
      </aside>
    </div>
  </div>;
}

/** "decision error, move 24, vs. name" becomes "Move 24 against name". */
function queueLabel(summary: string): string {
  const match = /move (\d+), vs\. (.+)$/.exec(summary);
  return match ? `Move ${match[1]} against ${match[2]}` : summary;
}
