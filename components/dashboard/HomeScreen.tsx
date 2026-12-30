"use client";

import { startTransition, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { UserProfileCache } from "@/lib/profile-cache-types";
import { loadProfile } from "@/lib/profile-cache";
import { refreshProfile } from "@/lib/ui/analyseGames";
import EarlyRead from "@/components/dashboard/EarlyRead";
import LockedCard from "@/components/dashboard/LockedCard";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import ChessgroundBoard from "@/components/board/ChessgroundBoard";
import BoardTransition from "@/components/ui/BoardTransition";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import type { Key } from "chessground/types";

interface LeadPosition { key: string; fen: string; playedUci: string; playerColor: "white" | "black" }

const WEEKLY_GOAL = 7;

interface HomeSummary {
  resolvedKeys: string[];
  weeklyResolvedCount: number;
  totalGames: number;
  evaluatedGames: number;
}

function labelForFlagType(flagType: string): string {
  const labels: Record<string, string> = {
    decision_error: "You never recovered from it.",
    evaluation_cascade: "It was one of several slips in a row.",
    collapse: "You played it far faster than usual.",
    pattern_repeat: "You have made this kind of mistake before.",
    tilt_cascade: "It was one of several slips in a row.",
    time_paradox: "You had already spent a long time on it.",
  };
  return labels[flagType] ?? "";
}

// What Home last showed, so coming back to it is instant while it refreshes.
let lastShown: { userId: string; profile?: UserProfileCache; summary?: HomeSummary; position?: LeadPosition } | null = null;
function remember(userId: string, part: Omit<NonNullable<typeof lastShown>, "userId">) {
  lastShown = { ...(lastShown?.userId === userId ? lastShown : null), userId, ...part };
}

export default function HomeScreen({ userId }: { userId: string }) {
  const [seen] = useState(() => lastShown?.userId === userId ? lastShown : null);
  const [profile, setProfile] = useState<UserProfileCache | null>(seen?.profile ?? null);
  const [summary, setSummary] = useState<HomeSummary | null>(seen?.summary ?? null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const handleProfileRefresh = (event: Event) => {
      const detail = (event as CustomEvent<{ newGamesCount: number }>).detail;
      if (typeof detail?.newGamesCount === "number") {
        setProfile((current) => current ? { ...current, pendingNewGamesCount: detail.newGamesCount } : current);
      }
    };
    window.addEventListener("eightsquare:profile-cache-refreshed", handleProfileRefresh);
    void loadProfile(userId).then((value) => {
      if (active && !seen?.profile) startTransition(() => setProfile(value));
      // The copy on this device paints first; the account has the last word.
      return refreshProfile(userId).then((fresh) => {
        const known = JSON.stringify(seen?.profile ?? value);
        remember(userId, { profile: fresh });
        if (active && known !== JSON.stringify(fresh)) startTransition(() => setProfile((current) => ({ ...fresh, pendingNewGamesCount: current?.pendingNewGamesCount ?? fresh.pendingNewGamesCount })));
      }).catch((refreshError: unknown) => console.warn("Showing the saved copy of your profile:", refreshError));
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
    });
    void fetch("/api/profile-cache/home", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error(`Could not load Home data (${response.status}).`);
      return await response.json() as HomeSummary;
    }).then((value) => {
      const known = JSON.stringify(seen?.summary);
      remember(userId, { summary: value });
      if (active && known !== JSON.stringify(value)) startTransition(() => setSummary(value));
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
    });
    return () => {
      active = false;
      window.removeEventListener("eightsquare:profile-cache-refreshed", handleProfileRefresh);
    };
  }, [userId, seen]);

  const unresolvedFlags = useMemo(() => {
    if (!profile || !summary) return [];
    const resolved = new Set(summary.resolvedKeys);
    const severityRank = { high: 3, medium: 2, low: 1 } as const;
    return profile.flaggedMoments.filter((flag) => !resolved.has(`${flag.internalGameId}:${flag.ply}`))
      .sort((a, b) => severityRank[b.severity] - severityRank[a.severity] || (b.cpLoss ?? -1) - (a.cpLoss ?? -1));
  }, [profile, summary]);

  const lead = unresolvedFlags[0];
  const leadKey = lead ? `${lead.internalGameId}:${lead.ply}` : null;
  const [position, setPosition] = useState<LeadPosition | null>(seen?.position ?? null);

  useEffect(() => {
    if (!leadKey || seen?.position?.key === leadKey) return;
    let active = true;
    const [gameId, ply] = leadKey.split(":");
    void fetch(`/api/position?${new URLSearchParams({ gameId: gameId!, ply: ply! })}`).then(async (response) => {
      if (!response.ok) throw new Error(`Could not load the position (${response.status}).`);
      return await response.json() as Omit<LeadPosition, "key">;
    }).then((value) => {
      const found = { key: leadKey, ...value };
      remember(userId, { position: found });
      if (active) startTransition(() => setPosition(found));
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
    });
    return () => { active = false; };
  }, [leadKey, userId, seen]);

  if (!profile || !summary) {
    return error
      ? <p role="alert" className="text-sm text-ink-2">{error} Refresh the page to try again.</p>
      : <DashboardPageFallback />;
  }

  const leadPosition = position?.key === leadKey ? position : null;
  const leadHref = lead ? `/dashboard/games/${encodeURIComponent(lead.internalGameId)}?ply=${lead.ply}` : "";
  const cost = !lead ? "" : lead.cpLoss !== null
    ? `It cost you ${(lead.cpLoss / 100).toFixed(1)} pawns.`
    : lead.mateAfter !== null && lead.mateAfter < 0
      ? `It allowed mate in ${Math.abs(lead.mateAfter)}.`
      : `It gave up a mate in ${lead.mateBefore ?? "?"}.`;

  return <div className="space-y-14">
    {profile.pendingNewGamesCount > 0 && <p role="status" className="text-sm">
      <Link href="/dashboard/account#game-sync" className="font-medium text-baize underline underline-offset-4">{profile.pendingNewGamesCount} new {profile.pendingNewGamesCount === 1 ? "game" : "games"} on Lichess. Sync now</Link>
    </p>}

    {lead ? <section className="grid items-center gap-x-12 gap-y-6 wide:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] short:gap-x-6">
      <Link href={leadHref} aria-label={`Open move ${lead.moveNumber} against ${lead.opponentUsername}`} className="board-fit block">
        <BoardTransition><div className="overflow-hidden rounded-lg">{leadPosition
          ? <ChessgroundBoard fen={leadPosition.fen} orientation={leadPosition.playerColor}
              ghostArrows={[{ from: leadPosition.playedUci.slice(0, 2) as Key, to: leadPosition.playedUci.slice(2, 4) as Key, tint: "#d2311f", label: "Played" }]} />
          : <div className="board-blank aspect-square" />}</div></BoardTransition>
      </Link>
      <div>
        <h1 className="title">Move {lead.moveNumber} against {lead.opponentUsername}. What would you play now?</h1>
        <p className="mt-4 max-w-md text-base text-ink-2">
          You played <span className="notation text-ink">{lead.san}</span>{lead.result === "loss" ? " and lost the game" : ""}. {cost} {labelForFlagType(lead.flagType)}
        </p>
        <div className="mt-7 flex flex-wrap gap-2">
          <Button href={`${leadHref}&spar=1`} variant="primary" size="md">Play it again</Button>
          <Button href={leadHref} size="md">See what happened</Button>
        </div>
        {unresolvedFlags.length > 1 && <p className="mt-6 text-sm text-ink-3">
          <Link href="/dashboard/practice" className="underline decoration-line-strong underline-offset-4 hover:text-ink">{unresolvedFlags.length - 1} more {unresolvedFlags.length === 2 ? "position" : "positions"}</Link> waiting after this one.
        </p>}
      </div>
    </section> : <PageHeader
      title={summary.totalGames === 0 ? "Bring in your games" : "Nothing left to fix"}
      description={summary.totalGames === 0 ? "Sync your Lichess history and the first position to work on will appear here." : "Every flagged position has been played through. New ones appear after your next games are analysed."}
      aside={summary.totalGames === 0
        ? <Button href="/dashboard/account#game-sync" variant="primary" size="md">Sync games</Button>
        : <Button href="/dashboard/practice" size="md">Open practice</Button>} />}
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}

    <div className="grid gap-x-12 gap-y-12 wide:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] short:gap-x-6">
      <EarlyRead
        flags={profile.flaggedMoments.map((flag) => ({ gameId: flag.internalGameId, phase: flag.gamePhase, cpLoss: flag.cpLoss }))}
        evaluatedGames={summary.evaluatedGames}
        totalGames={summary.totalGames}
      />
      <LockedCard current={summary.weeklyResolvedCount} total={WEEKLY_GOAL} label="Played through this week" />
    </div>
  </div>;
}
