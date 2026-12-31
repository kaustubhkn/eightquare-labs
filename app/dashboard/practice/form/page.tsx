import type { Metadata } from "next";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import { Suspense } from "react";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { getDashboardData } from "@/lib/dashboard/getDashboardData";
import {
  getAmbientPaceAggregate,
  getBlunderHourStats,
  getComebackIndex,
  getMostExpensiveMove,
  getSelfCpLossTrend,
} from "@/lib/dashboard/getSignatureSignals";
import MostExpensiveMove from "@/components/dashboard/MostExpensiveMove";
import ComebackIndex from "@/components/dashboard/ComebackIndex";
import BlunderHour from "@/components/dashboard/BlunderHour";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Form" };

const PHASES = ["opening", "middlegame", "endgame"] as const;

export default function PracticeFormPage() {
  return <Suspense fallback={<DashboardPageFallback />}><FormPageContent /></Suspense>;
}

async function FormPageContent() {
  const userId = getSessionUserId(await auth());
  const source = await resolveSourceFilter();
  if (!userId) return <p className="text-sm text-ink-2">Sign in to see your form.</p>;

  const [data, cpLossTrend, mostExpensiveMove, comebackIndex, blunderHour, ambientPace] = await Promise.all([
    getDashboardData(userId, source),
    getSelfCpLossTrend(userId, source),
    getMostExpensiveMove(userId, source),
    getComebackIndex(userId, source),
    getBlunderHourStats(userId, source),
    getAmbientPaceAggregate(userId, new Date(), source),
  ]);
  if (!data) return <p className="text-sm text-ink-2">Your account record is not available yet. Try refreshing after signing in.</p>;

  const profile = data.playerProfile;
  const maxSeconds = Math.max(...PHASES.map((phase) => profile?.avgMoveTimeSecByPhase[phase] ?? 0), 1);

  return <div className="space-y-12">
    <PageHeader title="Form" description="Whether your mistakes are getting smaller, and where your time goes." />

    <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
      <section>
        {cpLossTrend ? <>
          <h2 className="text-lg font-semibold">{cpLossTrend.trend === "improving" ? "Your mistakes are getting smaller" : cpLossTrend.trend === "worsening" ? "Your mistakes are getting bigger" : "Your mistakes are holding steady"}</h2>
          <dl className="mt-5 space-y-3">
            {([["Before", cpLossTrend.previousAvgCp, cpLossTrend.previousCount, "bg-ink/25"], ["Lately", cpLossTrend.recentAvgCp, cpLossTrend.recentCount, cpLossTrend.trend === "improving" ? "bg-baize" : cpLossTrend.trend === "worsening" ? "bg-flag" : "bg-ink/50"]] as const).map(([label, cp, count, fill]) => <div key={label} className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
              <dt>{label}</dt>
              <dd className="flex items-center gap-2"><span className={`h-5 rounded-sm ${fill}`} style={{ width: `${Math.max(3, cp / Math.max(cpLossTrend.previousAvgCp, cpLossTrend.recentAvgCp, 1) * 74)}%` }} /><span className="notation">{(cp / 100).toFixed(1)}</span></dd>
              <dd className="text-xs text-ink-3">{count} moves</dd>
            </div>)}
          </dl>
          <p className="mt-4 text-xs text-ink-3">Average pawns lost per flagged move. A change under a quarter of a pawn counts as steady.</p>
        </> : <>
          <h2 className="text-lg font-semibold">Not enough mistakes to compare yet</h2>
          <p className="mt-2 text-sm text-ink-2">Six flagged moves are needed: three recent and three before them.</p>
        </>}
      </section>

      <section>
        <h2 className="text-lg font-semibold">Time per move</h2>
                <div className="mt-6 space-y-4">
          {PHASES.map((phase) => {
            const seconds = profile?.avgMoveTimeSecByPhase[phase] ?? null;
            return <div key={phase}>
              <div className="mb-2 flex justify-between text-xs">
                <span className="capitalize text-ink-2">{phase}</span>
                <span className="tabular-nums text-ink-2">{seconds === null ? "No clock data" : `${seconds.toFixed(1)}s`}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-sm bg-ink/10"><div className="h-full bg-baize" style={{ width: `${seconds === null ? 0 : Math.max(4, seconds / maxSeconds * 100)}%` }} /></div>
            </div>;
          })}
        </div>
      </section>
    </div>

    <div className="grid gap-x-12 gap-y-10 border-t border-line pt-10 lg:grid-cols-2">
      <MostExpensiveMove move={mostExpensiveMove} />
      <ComebackIndex data={comebackIndex} />
      <BlunderHour data={blunderHour} />
    </div>
    {ambientPace && <section>
      <h2 className="text-lg font-semibold">Mistakes that come in runs</h2>
      <p className="mt-1 max-w-2xl text-sm text-ink-2">In {ambientPace.gameCount} games you lost ground over several moves in a row, most often in the {ambientPace.phase} of the {ambientPace.openingName}.</p>
    </section>}
  </div>;
}
