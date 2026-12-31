import type { Metadata } from "next";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { getDashboardData } from "@/lib/dashboard/getDashboardData";
import { getPersonalRecords } from "@/lib/dashboard/getSignatureSignals";
import { getPatternsData, weaknessPatternGamesHref } from "@/lib/patterns/getPatternsData";
import SignatureShareCard from "@/components/dashboard/SignatureShareCard";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import SectionHead from "@/components/ui/SectionHead";
import EarlyRead from "@/components/dashboard/EarlyRead";
import NemesisSquare from "@/components/dashboard/NemesisSquare";
import PersonalRecords from "@/components/dashboard/PersonalRecords";

export const metadata: Metadata = { title: "Signature" };

export default function SignaturePage() {
  return <Suspense fallback={<DashboardPageFallback />}><SignaturePageContent /></Suspense>;
}

async function SignaturePageContent() {
  const userId = getSessionUserId(await auth());
  const source = await resolveSourceFilter();
  const [data, patterns, records] = await Promise.all([
    userId ? getDashboardData(userId, source) : Promise.resolve(null),
    userId ? getPatternsData(userId, source) : Promise.resolve(null),
    userId ? getPersonalRecords(userId, source) : Promise.resolve(null),
  ]);

  if (!data || !patterns || !records) {
    return <p className="text-sm text-ink-2">Your account record is not available yet. Try refreshing after signing in.</p>;
  }

  const flags = data.recentFlags;

  return <div className="space-y-14">
    <PageHeader title="Your signature" description={`How you play, from ${data.evaluatedGames.toLocaleString("en")} analysed games of ${data.totalGames.toLocaleString("en")}.`} aside={<SignatureShareCard
      username={data.username}
      games={data.totalGames}
      evaluatedGames={data.evaluatedGames}
      patternCount={data.weaknessSummary.patternCount}
      topOpenings={(data.playerProfile?.mostCommonOpenings ?? []).slice(0, 3)}
      tempo={(["opening", "middlegame", "endgame"] as const).map((phase) => ({ phase, seconds: data.playerProfile?.avgMoveTimeSecByPhase[phase] ?? null }))}
    />} />

    <div className="grid gap-12 lg:grid-cols-2">
      <EarlyRead
        recentOnly
        flags={flags.map((flag) => ({ gameId: flag.gameId, phase: flag.phase, cpLoss: flag.cpLoss }))}
        evaluatedGames={data.evaluatedGames}
        totalGames={data.totalGames}
      />
      <NemesisSquare data={patterns.bias} />
    </div>

    {patterns.weaknessPatterns.length > 0 && <section>
      <SectionHead title="Mistakes you repeat" href="/dashboard/signature/patterns" linkLabel="All patterns" />
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {patterns.weaknessPatterns.slice(0, 5).map((pattern) => {
          const href = weaknessPatternGamesHref(pattern.occurrences);
          return <li key={pattern.id} className="flex min-h-12 items-center gap-4 py-2 text-sm">
            <span className="min-w-0 flex-1">{pattern.description}</span>
            <span className="notation shrink-0 text-ink-2">{pattern.occurrenceCount} times</span>
            {href && <Link href={href} className="shrink-0 text-baize underline underline-offset-4">Review</Link>}
          </li>;
        })}
      </ul>
    </section>}

    <div id="records" className="scroll-mt-6"><PersonalRecords records={records} /></div>
  </div>;
}
