import type { Metadata } from "next";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { getOpeningsData } from "@/lib/openings/getOpeningsData";
import { getOpeningBreadth } from "@/lib/dashboard/getSignatureSignals";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Openings" };

export default function PracticeOpeningsPage() {
  return <Suspense fallback={<DashboardPageFallback />}><OpeningsPageContent /></Suspense>;
}

async function OpeningsPageContent() {
  const userId = getSessionUserId(await auth());
  const source = await resolveSourceFilter();
  if (!userId) return <p className="text-sm text-ink-2">Sign in to see your openings.</p>;
  const [openings, breadth] = await Promise.all([
    getOpeningsData(userId, source),
    getOpeningBreadth(userId, source),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Openings" description="Riskiest first." />
      {openings.length === 0 ? (
        <p className="border-y border-line py-14 text-sm text-ink-2">An opening needs at least two games before it can be ranked.</p>
      ) : <ol className="divide-y divide-line border-y border-line">
        {openings.map((opening) => {
          const body = <>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{opening.name}</span>
              <span className="text-xs text-ink-3">{opening.eco ? <span className="notation">{opening.eco}</span> : "No opening code"}, {opening.gamesPlayed} games</span>
            </span>
            <span className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
              <span title={`Won ${Math.round(opening.winRate * 100)}%, lost ${Math.round(opening.lossRate * 100)}%`} className="grow-x flex h-3 overflow-hidden rounded-sm bg-ink/15" aria-hidden="true">
                <span className="bg-baize" style={{ width: `${opening.winRate * 100}%` }} />
                <span className="ml-auto bg-flag" style={{ width: `${opening.lossRate * 100}%` }} />
              </span>
              <span className="sr-only">Won {Math.round(opening.winRate * 100)}%, lost {Math.round(opening.lossRate * 100)}%</span>
            </span>
            <span className="col-start-2 row-start-1 text-right text-sm sm:col-start-3"><span className="notation">{opening.flagCount}</span> <span className="text-ink-2">flagged</span></span>
          </>;
          const layout = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-8 gap-y-2 py-4 text-sm sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_6rem]";
          return <li key={opening.eco ?? opening.name}>
            {opening.eco ? <Link className={`${layout} hover:bg-ink/[0.03]`} href={`/dashboard/practice/openings/${encodeURIComponent(opening.eco)}`}>{body}</Link> : <div className={layout}>{body}</div>}
          </li>;
        })}
      </ol>}
      {breadth.distinctEcoCount > 0 && <p className="text-xs text-ink-3">{breadth.distinctEcoCount} different openings in {breadth.gamesWithEco} games.</p>}
    </div>
  );
}
