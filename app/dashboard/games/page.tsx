import type { Metadata } from "next";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { getGamesData } from "@/lib/dashboard/getGamesData";
import { getGameCurves } from "@/lib/ui/gameCurves";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import GameStrip from "@/components/ui/GameStrip";
import Button from "@/components/ui/Button";

export const metadata: Metadata = { title: "Games" };

const RESULT = {
  win: { label: "Won", className: "font-semibold text-baize" },
  loss: { label: "Lost", className: "text-flag" },
  draw: { label: "Drew", className: "text-ink-3" },
} as const;

const PHASE_FILTERS = [["opening", "Opening"], ["middlegame", "Middlegame"], ["endgame", "Endgame"]] as const;
const SEVERITY_FILTERS = [["high", "Big mistakes"], ["medium", "Medium"], ["low", "Small"]] as const;

interface GamesPageProps {
  searchParams: Promise<{ page?: string | string[]; opening?: string | string[]; severity?: string | string[]; phase?: string | string[]; gameIds?: string | string[]; occurrences?: string | string[]; occurrenceCount?: string | string[] }>;
}

export default function GamesPage(props: GamesPageProps) {
  return <Suspense fallback={<DashboardPageFallback />}><GamesPageContent {...props} /></Suspense>;
}

async function GamesPageContent({ searchParams }: GamesPageProps) {
  const [{ page: rawPage, opening: rawOpening, severity: rawSeverity, phase: rawPhase, gameIds: rawGameIds, occurrences: rawOccurrences, occurrenceCount: rawOccurrenceCount }, session] = await Promise.all([searchParams, auth()]);
  const userId = getSessionUserId(session);
  const source = await resolveSourceFilter();
  if (!userId) return <EmptyState title="Session unavailable" detail="Sign in again to view your saved games." />;

  const pageValue = Array.isArray(rawPage) ? rawPage[0] : rawPage;
  const requestedPage = pageValue && /^\d+$/.test(pageValue) ? Number.parseInt(pageValue, 10) : 1;
  const openingValue = Array.isArray(rawOpening) ? rawOpening[0] : rawOpening;
  const severityValue = Array.isArray(rawSeverity) ? rawSeverity[0] : rawSeverity;
  const phaseValue = Array.isArray(rawPhase) ? rawPhase[0] : rawPhase;
  const gameIdsValue = Array.isArray(rawGameIds) ? rawGameIds.join(",") : rawGameIds;
  const gameIds = gameIdsValue === undefined
    ? undefined
    : [...new Set(gameIdsValue.split(",").slice(0, 50).filter((id) => /^[A-Za-z0-9_-]{1,128}$/.test(id)))];
  const occurrenceValue = Array.isArray(rawOccurrences) ? rawOccurrences.join(",") : rawOccurrences;
  const occurrencePlysByGame = new Map<string, number[]>();
  for (const token of (occurrenceValue ?? "").split(",").slice(0, 50)) {
    const match = /^([A-Za-z0-9_-]{1,128}):(\d{1,6})$/.exec(token);
    if (!match || (gameIds && !gameIds.includes(match[1]))) continue;
    const ply = Number.parseInt(match[2], 10);
    if (!Number.isSafeInteger(ply)) continue;
    occurrencePlysByGame.set(match[1], [...(occurrencePlysByGame.get(match[1]) ?? []), ply]);
  }
  const occurrenceCountValue = Array.isArray(rawOccurrenceCount) ? rawOccurrenceCount[0] : rawOccurrenceCount;
  const linkedPatternOccurrences = [...occurrencePlysByGame.values()].reduce((sum, plys) => sum + plys.length, 0);
  const parsedOccurrenceCount = occurrenceCountValue && /^\d+$/.test(occurrenceCountValue)
    ? Number(occurrenceCountValue)
    : NaN;
  const totalPatternOccurrences = Number.isSafeInteger(parsedOccurrenceCount) && parsedOccurrenceCount >= linkedPatternOccurrences
    ? parsedOccurrenceCount
    : linkedPatternOccurrences;
  const openingEco = openingValue && /^[A-E]\d{2}$/i.test(openingValue) ? openingValue.toUpperCase() : undefined;
  const severity = severityValue === "low" || severityValue === "medium" || severityValue === "high" ? severityValue : undefined;
  const phase = phaseValue === "opening" || phaseValue === "middlegame" || phaseValue === "endgame" ? phaseValue : undefined;
  const data = await getGamesData(userId, requestedPage, { openingEco, severity, phase, gameIds }, false, source);

  const curves = await getGameCurves(userId, data.games);

  const filterHref = (next: { severity?: string; phase?: string }) => gamesPageHref(1, openingEco, next.severity, next.phase);
  const filtered = Boolean(openingEco || severity || phase || gameIds);

  return (
    <div className="space-y-6">
      <PageHeader title="Games" description={gameIds
        ? `${linkedPatternOccurrences} of ${totalPatternOccurrences} positions behind this pattern${totalPatternOccurrences > linkedPatternOccurrences ? ". Links are limited to 50" : ""}.`
        : `${data.totalGames.toLocaleString("en")} ${filtered ? "matching" : "saved"}, ${data.evaluatedGames.toLocaleString("en")} analysed.`} />

      {gameIds || openingEco ? <div className="flex flex-wrap items-center gap-3 text-sm">
        {openingEco && <span>Opening <span className="notation">{openingEco}</span>{severity ? `, ${severity} severity` : ""}</span>}
        <Link href="/dashboard/games" className="py-1.5 text-baize underline underline-offset-4">Show all games</Link>
      </div> : <div className="flex flex-wrap items-center gap-x-6 gap-y-2" role="group" aria-label="Filter games by their flagged moves">
        <FilterRow label="Mistakes in" options={PHASE_FILTERS} active={phase} href={(value) => filterHref({ severity, phase: value })} />
        <FilterRow label="Size" options={SEVERITY_FILTERS} active={severity} href={(value) => filterHref({ severity: value, phase })} />
      </div>}

      {data.games.length === 0 ? (
        filtered
          ? <EmptyState title="No games match" detail="Try another phase or size of mistake." action={<Button href="/dashboard/games">Clear filters</Button>} />
          : <EmptyState title="No saved games yet" detail="Sync your Lichess history and your games will be listed here." action={<Button href="/dashboard/account#game-sync" variant="primary">Sync games</Button>} />
      ) : <ul key={`${phase}:${severity}:${data.page}`} className="arrive divide-y divide-line border-y border-line">
        {data.games.map((game) => {
          const occurrences = occurrencePlysByGame.get(game.id);
          const result = RESULT[game.result as keyof typeof RESULT] ?? RESULT.draw;
          const href = `/dashboard/games/${encodeURIComponent(game.id)}${occurrences ? `?ply=${occurrences[0]}` : game.flags.length ? `?ply=${game.flags[0]!.ply}` : ""}`;
          return <li key={game.id} className="group relative grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-4 hover:bg-ink/[0.03] md:grid-cols-[2.75rem_minmax(0,15rem)_minmax(0,1fr)_3.5rem]">
            <span className={`text-sm ${result.className}`}>{result.label}</span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold"><Link href={href} className="after:absolute after:inset-0">{game.opponentUsername}{game.opponentRating ? <span className="notation ml-1.5 font-normal text-ink-3">{game.opponentRating}</span> : null}</Link></h2>
              <p className="truncate text-xs text-ink-3">{game.openingName ?? "Opening not recorded"}</p>
              {occurrences && <p className="text-xs text-warn">{occurrences.length === 1 ? "Move" : "Moves"} {occurrences.map((ply) => Math.floor(ply / 2) + 1).join(", ")}</p>}
            </div>
            <div className="col-span-3 row-start-2 md:col-span-1 md:col-start-3 md:row-start-1">
              {game.evaluated ? <GameStrip curve={curves.get(game.id) ?? null} moveCount={game.moveCount} flags={game.flags} className="h-11" /> : <p className="text-xs text-ink-3">Not analysed yet. <Link href="/dashboard/account#game-sync" className="relative z-10 text-baize underline underline-offset-4">Analyse games</Link></p>}
              <span className="sr-only">{game.flags.length} flagged {game.flags.length === 1 ? "move" : "moves"}</span>
            </div>
            <div className="text-right text-xs text-ink-3">
              <p>{game.createdAt ? new Intl.DateTimeFormat("en", { day: "numeric", month: "short" }).format(game.createdAt) : ""}</p>
            </div>
          </li>;
        })}
      </ul>}

      {data.totalPages > 1 && <nav aria-label="Game pages" className="flex items-center justify-between text-sm">
        {data.page > 1 ? <Button size="md" href={gamesPageHref(data.page - 1, openingEco, severity, phase, gameIds, occurrenceValue, totalPatternOccurrences)}>Newer</Button> : <Button size="md" disabled disabledCursor="default">Newer</Button>}
        <span className="notation text-ink-2">{data.page} of {data.totalPages}</span>
        {data.page < data.totalPages ? <Button size="md" href={gamesPageHref(data.page + 1, openingEco, severity, phase, gameIds, occurrenceValue, totalPatternOccurrences)}>Older</Button> : <Button size="md" disabled disabledCursor="default">Older</Button>}
      </nav>}
    </div>
  );
}

function FilterRow({ label, options, active, href }: {
  label: string;
  options: readonly (readonly [string, string])[];
  active?: string;
  href: (value?: string) => string;
}) {
  return <div className="flex max-w-full items-center gap-1 overflow-x-auto">
    <span className="mr-1 shrink-0 text-xs text-ink-3">{label}</span>
    {options.map(([value, text]) => {
      const on = active === value;
      return <Link key={value} href={href(on ? undefined : value)} aria-current={on ? "true" : undefined} scroll={false}
        className={`press flex min-h-9 shrink-0 items-center rounded-md px-2.5 text-xs ${on ? "bg-ink font-medium text-paper" : "text-ink-2 hover:bg-ink/5 hover:text-ink"}`}>{text}</Link>;
    })}
  </div>;
}

function gamesPageHref(page: number, openingEco?: string, severity?: string, phase?: string, gameIds?: string[], occurrences?: string, occurrenceCount?: number) {
  const params = new URLSearchParams({ page: String(page) });
  if (openingEco) params.set("opening", openingEco);
  if (severity) params.set("severity", severity);
  if (phase) params.set("phase", phase);
  if (gameIds) params.set("gameIds", gameIds.join(","));
  if (occurrences) params.set("occurrences", occurrences);
  if (occurrenceCount !== undefined) params.set("occurrenceCount", String(occurrenceCount));
  return `/dashboard/games?${params.toString()}`;
}

function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return <div className="border-y border-line py-14">
    <h2 className="text-lg font-semibold">{title}</h2>
    <p className="mt-1 text-sm text-ink-2">{detail}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>;
}
