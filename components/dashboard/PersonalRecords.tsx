import Link from "next/link";
import type { PersonalRecords as PersonalRecordsData } from "@/lib/dashboard/getSignatureSignals";

function formatDate(iso: string | null): string {
  return iso ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(iso)) : "";
}

export default function PersonalRecords({ records, heading = "Your best games" }: { records: PersonalRecordsData; heading?: string | null }) {
  const { biggestComeback, longestWin, bestWinVsHigherRated } = records;
  const rows = [
    bestWinVsHigherRated && {
      label: "Strongest opponent beaten",
      value: `${bestWinVsHigherRated.opponentUsername}, rated ${bestWinVsHigherRated.opponentRating}`,
      detail: `${bestWinVsHigherRated.ratingGap} points above you`,
      date: formatDate(bestWinVsHigherRated.playedAt),
      href: `/dashboard/games/${bestWinVsHigherRated.gameId}`,
    },
    biggestComeback && {
      label: "Biggest comeback",
      value: `Won against ${biggestComeback.opponentUsername}`,
      detail: biggestComeback.forcedMateAgainstPlayerIn !== null
        ? `after facing mate in ${biggestComeback.forcedMateAgainstPlayerIn}`
        : `from about ${(Math.abs(biggestComeback.worstCpForPlayer ?? 0) / 100).toFixed(1)} pawns down, by engine estimate`,
      date: formatDate(biggestComeback.playedAt),
      href: `/dashboard/games/${biggestComeback.gameId}?ply=${biggestComeback.ply}`,
    },
    longestWin && {
      label: "Longest win",
      value: `${Math.ceil(longestWin.plyCount / 2)} moves`,
      detail: `against ${longestWin.opponentUsername}`,
      date: formatDate(longestWin.playedAt),
      href: `/dashboard/games/${longestWin.gameId}`,
    },
  ].filter((row) => row !== null);
  if (!rows.length) return heading === null ? <p className="text-sm text-ink-2">Your records will appear after a few analysed wins.</p> : null;

  return <section>
    {heading && <h2 className="mb-4 text-lg font-semibold">{heading}</h2>}
    <ul className="divide-y divide-line border-y border-line">
      {rows.map((row) => <li key={row.label}>
        <Link href={row.href} className="grid gap-x-6 gap-y-0.5 py-3.5 text-sm hover:bg-ink/[0.03] sm:grid-cols-[13rem_minmax(0,1fr)_auto] sm:items-baseline">
          <span className="text-ink-2">{row.label}</span>
          <span><span className="font-semibold">{row.value}</span> <span className="text-ink-2">{row.detail}</span></span>
          <span className="text-xs text-ink-3">{row.date}</span>
        </Link>
      </li>)}
    </ul>
  </section>;
}
