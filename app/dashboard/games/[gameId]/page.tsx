import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import GameReplay from "@/components/board/GameReplay";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import { getEffectiveRatingSignal } from "@/lib/opponent/effectiveRating";
import { getAmbientPaceSignal } from "@/lib/pace/getAmbientPaceSignal";
import AmbientPaceSignal from "@/components/board/AmbientPaceSignal";
import type { EvalPoint } from "@/types";
import GameFallback from "@/components/dashboard/GameFallback";

export const metadata: Metadata = { title: "Game review" };

interface GamePageProps {
  params: Promise<{ gameId: string }>;
}

function readEvalPoints(value: unknown): EvalPoint[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): EvalPoint[] => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const point = entry as Partial<EvalPoint>;
    const nullableNumber = (item: unknown) => item === null || (typeof item === "number" && Number.isFinite(item));
    if (!Number.isInteger(point.ply) || !nullableNumber(point.cpBefore) || !nullableNumber(point.cpAfter)
      || !nullableNumber(point.mateBefore) || !nullableNumber(point.mateAfter) || typeof point.depth !== "number") return [];
    return [point as EvalPoint];
  });
}

function summarizeGame(moves: string[], flags: unknown[]) {
  if (moves.length === 0) return "No saved moves are available for this game yet.";
  if (flags.length === 0) return "Nothing was flagged.";
  return "";
}

type SavedGamePageProps = GamePageProps & { searchParams: Promise<{ ply?: string; spar?: string }> };

export default function SavedGamePage(props: SavedGamePageProps) {
  return <Suspense fallback={<GameFallback />}><SavedGamePageContent {...props} /></Suspense>;
}

async function SavedGamePageContent({ params, searchParams }: SavedGamePageProps) {
  const [{ gameId }, query, session] = await Promise.all([params, searchParams, auth()]);
  const userId = getSessionUserId(session);
  if (!userId) notFound();

  // Scope the lookup to the authenticated owner. A guessed database id must
  // never expose another account's game.
  const game = await prisma.game.findFirst({
    where: { id: gameId, userId },
    include: { flags: { orderBy: { ply: "asc" } }, eval: { select: { points: true } } },
  });
  if (!game) notFound();
  const [effectiveRating, paceSignal, weaknessRow] = await Promise.all([
    getEffectiveRatingSignal(userId, game.opponentUsername),
    getAmbientPaceSignal(userId, gameId),
    prisma.weaknessProfileRow.findUnique({ where: { userId }, select: { patterns: true } }),
  ]);
  const moves = Array.isArray(game.moves)
    ? game.moves.filter((move): move is string => typeof move === "string")
    : [];
  const requestedPly = query.ply && /^\d+$/.test(query.ply) ? Number.parseInt(query.ply, 10) : 0;
  const initialPly = Number.isSafeInteger(requestedPly) && requestedPly <= moves.length ? requestedPly : 0;
  const patterns = Array.isArray(weaknessRow?.patterns) ? weaknessRow.patterns : [];
  const patternDescriptionById = new Map(patterns.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const pattern = entry as { id?: unknown; description?: unknown };
    return typeof pattern.id === "string" && typeof pattern.description === "string"
      ? [[pattern.id, pattern.description] as const]
      : [];
  }));
  const flags = game.flags.map((flag) => ({
    ply: flag.ply,
    san: flag.san,
    severity: flag.severity,
    flagType: flag.flagType,
    cpLoss: flag.cpLoss,
    mateBefore: flag.mateBefore,
    mateAfter: flag.mateAfter,
    evalConfidence: flag.evalConfidence as "full" | "mate_only" | "degraded" | "degraded_mate_only",
    explanation: flag.explanation,
    timeSpentSec: flag.timeSpentSec,
    phaseAvgSec: flag.phaseAvgSec,
    gamePhase: flag.gamePhase,
    findability: flag.findability as { rank: number | null; probability: number; model?: string } | null,
    patternDescription: flag.matchedWeaknessId ? patternDescriptionById.get(flag.matchedWeaknessId) ?? null : null,
  }));
  const gameSummary = summarizeGame(moves, flags);

  return (
    <div className="space-y-6">
      <PageHeader
        title={<><span className="font-normal text-ink-3">{game.result === "win" ? "Won against" : game.result === "loss" ? "Lost to" : "Drew with"}</span> {game.opponentUsername}</>}
        description={<>
          {game.openingName ?? "Opening not recorded"}, you had {game.playerColor}
          {game.lichessCreatedAt && <>, <time dateTime={game.lichessCreatedAt.toISOString()} suppressHydrationWarning>{new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric" }).format(game.lichessCreatedAt)}</time></>}.{moves.length === 0 || flags.length === 0 ? ` ${gameSummary}` : ""}
        </>}
        aside={<div className="flex flex-wrap gap-2">
          {game.flags.length > 0 && <Button href={`/dashboard/games/${encodeURIComponent(gameId)}/ghost`}>Worst moment</Button>}
        </div>} />
      {paceSignal && <AmbientPaceSignal signal={paceSignal} />}
      <GameReplay
        key={`${gameId}:${initialPly}`}
        gameId={gameId}
        initialPly={initialPly}
        autoStartSpar={query.spar === "1"}
        moves={moves}
        flags={flags}
        evalPoints={readEvalPoints(game.eval?.points)}
        playerColor={game.playerColor === "black" ? "black" : "white"}
        maiaRating={game.opponentRating}
        humanRating={game.playerRating}
        opponentUsername={game.opponentUsername}
        effectiveRatingFires={effectiveRating.fires}
      />
    </div>
  );
}
