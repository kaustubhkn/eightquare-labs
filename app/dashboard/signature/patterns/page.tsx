import type { Metadata } from "next";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { getPatternsData, weaknessPatternGamesHref, weaknessPatternTagHref } from "@/lib/patterns/getPatternsData";
import BlindSpotsExplorer from "@/components/dashboard/BlindSpotsExplorer";
import PageHeader from "@/components/ui/PageHeader";
import PatternProgress from "@/components/dashboard/PatternProgress";
import { getPatternProgressDeltas } from "@/lib/dashboard/getSignatureSignals";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import Disclosure from "@/components/ui/Disclosure";
import SectionHead from "@/components/ui/SectionHead";
import Pill from "@/components/ui/Pill";

export const metadata: Metadata = { title: "Blind spots" };

export default function SignaturePatternsPage() {
  return <Suspense fallback={<DashboardPageFallback />}><PatternsPageContent /></Suspense>;
}

async function PatternsPageContent() {
  const session = await auth();
  const userId = getSessionUserId(session);
  const source = await resolveSourceFilter();
  if (!userId) return <EmptyState />;
  const [data, patternProgress] = await Promise.all([
    getPatternsData(userId, source),
    getPatternProgressDeltas(userId, source),
  ]);

  return (
    <div className="space-y-10">
      <PageHeader title="Blind spots" description="The squares and phases where your moves go wrong." />

      <BlindSpotsExplorer bias={data.bias} heatmap={data.heatmap} />

      <PatternProgress items={patternProgress} />

      {data.bias.meetsThreshold && <Disclosure title="Ranks, files and diagonals">
        <p className="text-sm text-ink-2">How often a move there was flagged. Highest first.</p>
        <div className="mt-5 grid gap-x-12 gap-y-8 sm:grid-cols-3">
          {([["Ranks", data.bias.axes.ranks], ["Files", data.bias.axes.files], ["Diagonals", data.bias.axes.diagonals]] as const).map(([title, entries]) => (
            <div key={title}>
              <h3 className="text-sm font-semibold">{title}</h3>
              {entries.length > 0 ? <dl className="mt-2 divide-y divide-line border-y border-line text-sm">
                {entries.slice(0, 3).map((entry) => <div key={entry.label} className="flex items-baseline justify-between gap-3 py-2.5">
                  <dt className="notation">{entry.label.replace("-", "–")}</dt>
                  <dd className="text-ink-2"><span className="notation text-ink">{Math.round(entry.flaggedRate * 100)}%</span> of {entry.moveCount} moves</dd>
                </div>)}
              </dl> : <p className="mt-2 text-sm text-ink-2">Not enough moves yet.</p>}
            </div>
          ))}
        </div>
      </Disclosure>}

      {data.weaknessPatterns.length > 0 && <section className="border-t border-line pt-10">
        <SectionHead title="Mistakes you repeat" />
        <ol className="mt-4 divide-y divide-line border-y border-line">
          {data.weaknessPatterns.map((pattern) => {
            const gamesHref = weaknessPatternGamesHref(pattern.occurrences);
            return <li key={pattern.id} className="py-4">
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <p className="font-medium">{pattern.description}</p>
                <span className="shrink-0">{gamesHref ? <Link href={gamesHref} aria-label={`Review ${pattern.occurrenceCount} occurrences of ${pattern.description}`} className="text-baize underline underline-offset-4">{pattern.occurrenceCount} times</Link> : `${pattern.occurrenceCount} times`}</span>
              </div>
              {pattern.tags.length > 0 && <ul className="mt-2 flex flex-wrap gap-1.5">{pattern.tags.map((tag) => {
                const tagHref = weaknessPatternTagHref(tag, pattern.occurrences);
                return <li key={tag}>{tagHref ? <Link href={tagHref} aria-label={`Filter this pattern's games by ${tag}`}><Pill>{tag}</Pill></Link> : <Pill>{tag}</Pill>}</li>;
              })}</ul>}
              <p className="mt-2 text-xs text-ink-3">Seen {new Date(pattern.firstSeenAt).toLocaleDateString()} to {new Date(pattern.lastSeenAt).toLocaleDateString()}</p>
            </li>;
          })}
        </ol>
      </section>}
    </div>
  );
}

function EmptyState() {
  return <div className="border-y border-line py-14"><h1 className="text-lg font-semibold">You are signed out</h1><p className="mt-1 text-sm text-ink-2">Sign in again to see your blind spots.</p></div>;
}
