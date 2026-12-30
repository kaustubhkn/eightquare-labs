import type { PatternProgressDelta } from "@/lib/dashboard/getSignatureSignals";
import ClaimCard from "@/components/dashboard/ClaimCard";
import Button from "@/components/ui/Button";

const TREND_STYLE = {
  improving: "text-baize",
  steady: "text-ink-2",
  worsening: "text-warn",
  baseline: "text-steel",
  untrained: "text-warn",
} as const;

function phaseLabel(phase: PatternProgressDelta["phase"]) {
  return phase === "middlegame" ? "Middlegame" : phase === "endgame" ? "Endgame" : "Opening";
}

function evidenceHref(item: PatternProgressDelta) {
  const evidence = item.evidence.slice(0, 50);
  const params = new URLSearchParams({
    gameIds: [...new Set(evidence.map((entry) => entry.gameId))].join(","),
    occurrences: evidence.map((entry) => `${entry.gameId}:${entry.ply}`).join(","),
    occurrenceCount: String(item.evidence.length),
  });
  return `/dashboard/games?${params.toString()}`;
}

function replayHref(entry: PatternProgressDelta["evidence"][number]) {
  return `/dashboard/games/${encodeURIComponent(entry.gameId)}?ply=${entry.ply}`;
}

function drillHref(entry: PatternProgressDelta["evidence"][number]) {
  return `${replayHref(entry)}&spar=1`;
}

function lossInPawns(cp: number) {
  return `${(cp / 100).toFixed(1)} pawns`;
}

function PhaseEvidence({ item, featured = false }: { item: PatternProgressDelta; featured?: boolean }) {
  const worst = [...item.evidence].sort((a, b) => b.cpLoss - a.cpLoss).slice(0, 3);
  const worstPosition = worst[0] ?? item.evidence[0];
  const cpChange = item.beforeAvgCp - item.afterAvgCp;
  const title = featured ? `${phaseLabel(item.phase)} moves cost you most` : phaseLabel(item.phase);

  return <div className={featured ? "" : "pt-2"}>
    {featured ? <h3 className="text-base font-semibold">{title}</h3> : <h3 className="text-sm font-medium text-ink">{phaseLabel(item.phase)} moments</h3>}
    {featured
      ? <div className="mt-3"><ClaimCard stat={lossInPawns(item.beforeAvgCp)} claim="Average cost" context={`Average flagged drop across ${item.beforeCount} moments in ${item.beforeGameCount} ${item.beforeGameCount === 1 ? "game" : "games"}.`} /></div>
      : <p className="mt-2 text-sm leading-6 text-ink">
        Average flagged drop: <strong className="font-semibold text-ink">{lossInPawns(item.beforeAvgCp)}</strong>
        <span className="ml-2 text-xs text-ink-3">{item.beforeCount} moments across {item.beforeGameCount} {item.beforeGameCount === 1 ? "game" : "games"}</span>
      </p>}
    {item.trend === "baseline" || item.trend === "untrained" ? <p className="mt-1 text-xs text-ink-2">{item.trend === "baseline" ? "Your baseline is set. We’ll compare the next similar flagged moment." : "Practice a position below to set your baseline for future games."}</p> : <p className={`mt-1 text-xs ${TREND_STYLE[item.trend]}`}>
      Since practice, average flagged drops are {cpChange > 0 ? `down ${lossInPawns(cpChange)}` : cpChange < 0 ? `up ${lossInPawns(Math.abs(cpChange))}` : "about the same"} across {item.afterCount} later {item.afterCount === 1 ? "moment" : "moments"}.
    </p>}
    {item.afterCount > 0 && item.afterCount < 3 && <p className="mt-1 text-2xs text-ink-3">Early read; more later moments can change the average.</p>}

    {worst.length > 0 && <ul className="mt-4 divide-y divide-line border-y border-line">
      {worst.map((entry) => <li key={`${entry.gameId}:${entry.ply}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
        <Button href={replayHref(entry)} className="shrink-0">Replay</Button>
        <span className="min-w-0 flex-1 text-xs text-ink-2">Move {Math.floor(entry.ply / 2) + 1} vs <span className="text-ink">{entry.opponentUsername}</span></span>
        <span className="text-sm text-ink-2">{lossInPawns(entry.cpLoss)}</span>
      </li>)}
    </ul>}

    <div className="mt-4 flex flex-wrap gap-2">
      <Button href={evidenceHref(item)} size="md" variant="secondary">
        See all {item.beforeCount} moments
      </Button>
      {worstPosition && <Button href={drillHref(worstPosition)} size="md" variant="primary">
        Drill this {item.phase}
      </Button>}
    </div>
  </div>;
}

export default function PatternProgress({ items }: { items: PatternProgressDelta[] }) {
  const ranked = [...items].sort((a, b) => b.beforeAvgCp - a.beforeAvgCp);
  const [featured, ...secondary] = ranked;

  if (!featured) return null;

  return <section>
    <h2 className="text-lg font-semibold">What practice is changing</h2>
    <p className="mt-1 text-xs leading-5 text-ink-3">How big these mistakes were before and after you practised them.</p>
    <div className="mt-5">
      <PhaseEvidence item={featured} featured />
      {secondary.length > 0 && <div className="mt-3 divide-y divide-line border-t border-line">
        {secondary.map((item) => <details key={item.patternId} className="group py-3">
          <summary className="flex cursor-pointer list-none items-center gap-3 py-1 text-sm text-ink-2 outline-none marker:hidden hover:text-ink focus-visible:ring-2 focus-visible:ring-baize [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="text-ink-3 transition group-open:rotate-90">›</span>
            <span className="flex-1">{phaseLabel(item.phase)}</span>
            <span className="text-xs tabular-nums text-ink-3">Average: {lossInPawns(item.beforeAvgCp)}</span>
          </summary>
          <div className="px-5 pb-3 pt-4"><PhaseEvidence item={item} /></div>
        </details>)}
      </div>}
    </div>
  </section>;
}
