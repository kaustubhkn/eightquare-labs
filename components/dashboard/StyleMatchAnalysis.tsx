"use client";

import { useEffect, useRef, useState } from "react";
import { computeGameVectorDetails, normalizeStyleVector } from "@/lib/matching/computeGameVector";
import { findNearestBigshots } from "@/lib/matching/profileMatcher";
import { MATCHING_CONFIG } from "@/config/matching";
import { PHASES, type MatchPhase, type StyleVector, type VectorCalibration } from "@/lib/matching/vectorSchema";
import type { EvalPoint, GameEval, ParsedGame } from "@/types";
import Button from "@/components/ui/Button";

export interface StyleMatchGame {
  id: string;
  opponentUsername: string;
  opponentRating: number | null;
  playerRating: number | null;
  playerColor: "white" | "black";
  moves: string[];
  clocks: number[] | null;
  clockInitialSec: number | null;
  clockIncrementSec: number | null;
  openingName: string | null;
  openingEco: string | null;
  rated: boolean;
  speed: string | null;
  createdAt: string | null;
  evaluation: { points: EvalPoint[]; engineVersion: string; evaluatedAt: string } | null;
  evaluationStatus: string | null;
}

interface StyleProfile {
  bigshotId: string;
  bigshotName: string;
  phase: MatchPhase;
  vector: StyleVector;
}

interface PhaseResult {
  phase: MatchPhase;
  vector: StyleVector;
  normalized: StyleVector;
  closest: { bigshotId: string; name: string; distance: number } | null;
  description: string[];
}

interface MoveQuality {
  averageDrop: number;
  steadyRate: number;
  count: number;
}

interface StyleMatchResult {
  phases: PhaseResult[];
  overall: { name: string; distance: number; phaseCount: number } | null;
  qualityByPhase: Partial<Record<MatchPhase, MoveQuality>>;
  pressure: { pressured: MoveQuality; other: MoveQuality } | null;
}

export default function StyleMatchAnalysis({
  games,
  profiles,
  calibration,
}: {
  games: StyleMatchGame[];
  profiles: StyleProfile[];
  calibration: VectorCalibration | null;
}) {
  const [selectedId, setSelectedId] = useState(games[0]?.id ?? "");
  const [analysisByGame, setAnalysisByGame] = useState<Record<string, { analysis: StyleMatchResult | null; failed: boolean }>>({});
  const analyzedIds = useRef(new Set<string>());
  const selected = games.find((game) => game.id === selectedId) ?? games[0];
  useEffect(() => {
    if (!calibration) return;
    let cancelled = false;
    let idleHandle: number | null = null;
    let timeoutHandle: number | null = null;
    const orderedGames = [...games].sort((a, b) =>
      Number(b.id === selected?.id) - Number(a.id === selected?.id)
    );
    const pending = orderedGames.filter((game) => hasCompleteEvaluation(game) && !analyzedIds.current.has(game.id));
    let index = 0;
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: (deadline: { timeRemaining: () => number }) => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };

    const schedule = () => {
      if (cancelled || index >= pending.length) return;
      if (idleWindow.requestIdleCallback) idleHandle = idleWindow.requestIdleCallback(runOne, { timeout: 500 });
      else timeoutHandle = window.setTimeout(runOne, 0);
    };
    const runOne = () => {
      if (cancelled || index >= pending.length) return;
      const game = pending[index++];
      analyzedIds.current.add(game.id);
      try {
        setAnalysisByGame((current) => ({ ...current, [game.id]: { analysis: analyzeStyleMatch(game, profiles, calibration), failed: false } }));
      } catch (error) {
        console.error("Could not analyze saved win", { gameId: game.id, error });
        setAnalysisByGame((current) => ({ ...current, [game.id]: { analysis: null, failed: true } }));
      }
      schedule();
    };
    schedule();
    return () => {
      cancelled = true;
      if (idleHandle !== null) idleWindow.cancelIdleCallback?.(idleHandle);
      if (timeoutHandle !== null) window.clearTimeout(timeoutHandle);
    };
  }, [games, profiles, calibration, selected?.id]);
  const analysisState = selected ? analysisByGame[selected.id] : undefined;
  const analysis = analysisState?.analysis;

  if (!selected) return null;

  return <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
    <section>
      <h2 className="text-lg font-semibold">Your wins</h2>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {games.map((game) => {
          const active = game.id === selected.id;
          const status = hasCompleteEvaluation(game) ? null : game.evaluationStatus === "queued" || game.evaluationStatus === "processing" ? "Analysing" : "Not analysed";
          return <li key={game.id}>
            <button type="button" aria-pressed={active} onClick={() => setSelectedId(game.id)} className={`w-full px-3 py-2.5 text-left ${active ? "bg-ink text-paper" : "hover:bg-ink/[0.05]"}`}>
              <span className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-semibold">{game.opponentUsername}</span>
                <span className={`shrink-0 text-xs ${active ? "" : "text-ink-3"}`}>{status ?? `${Math.ceil(game.moves.length / 2)} moves`}</span>
              </span>
              <span className={`block truncate text-xs ${active ? "" : "text-ink-2"}`}>{game.openingName ?? "Opening not recorded"}</span>
            </button>
          </li>;
        })}
      </ul>
    </section>

    <section className="min-w-0 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="text-2xl font-semibold leading-tight">{analysis?.overall ? `You played like ${analysis.overall.name}` : `Against ${selected.opponentUsername}`}</h2>
          <p className="mt-1 text-sm text-ink-2">{analysis?.overall ? `Your win against ${selected.opponentUsername}, ` : ""}{selected.openingName ?? "opening not recorded"}, with {selected.playerColor}</p>
        </div>
        <Button href={`/dashboard/games/${encodeURIComponent(selected.id)}`}>Open the game</Button>
      </div>

      {!calibration || profiles.length !== 90 ? <p className="text-sm text-warn">The library of 30 players is not installed on this server yet, so there is nothing to compare with.</p>
        : !analysisState && hasCompleteEvaluation(selected) ? <p role="status" className="text-sm text-ink-2">Comparing this game…</p>
        : !analysis ? <p className="max-w-xl text-sm text-ink-2">{analysisState?.failed
            ? "This game could not be replayed, so there is no comparison for it. Your other wins still work."
            : selected.evaluationStatus === "queued" || selected.evaluationStatus === "processing"
              ? "This game is still being analysed. Check back in a few minutes."
              : "This game has not been analysed. New rated wins are analysed after each sync."}</p>
        : <>
          <div className="grid gap-x-10 gap-y-8 md:grid-cols-3">
            {PHASES.map((phase) => {
              const result = analysis.phases.find((item) => item.phase === phase);
              const quality = analysis.qualityByPhase[phase];
              return <div key={phase}>
                <h3 className="text-sm capitalize text-ink-2">{phase}</h3>
                {result ? <>
                  <p className="text-lg font-semibold leading-snug">{result.closest?.name ?? "No clear match"}</p>
                  <ul className="mt-2 space-y-1 text-sm text-ink-2">{result.description.map((line) => <li key={line}>{line}.</li>)}</ul>
                </> : <p className="mt-1 text-sm text-ink-3">Too few moves to compare.</p>}
                {quality && <p className="mt-2 text-xs text-ink-3">Gave away {quality.averageDrop.toFixed(2)} pawns a move over {quality.count} moves</p>}
              </div>;
            })}
          </div>
          {analysis.pressure && <div>
            <h3 className="text-lg font-semibold">When the clock ran low</h3>
            <div className="mt-3 grid gap-x-10 gap-y-4 sm:grid-cols-2">
              <QualityCard title="Short of time" quality={analysis.pressure.pressured} />
              <QualityCard title="With time to think" quality={analysis.pressure.other} />
            </div>
            <p className="mt-3 text-sm text-ink-2">{pressureTakeaway(analysis.pressure.pressured, analysis.pressure.other)}</p>
          </div>}
          {phaseQualityTakeaway(analysis.qualityByPhase) && <p className="text-sm text-ink-2">{phaseQualityTakeaway(analysis.qualityByPhase)}</p>}
          <p className="max-w-2xl text-xs text-ink-3">The closest of 30 players by style, not strength. It describes this one game.</p>
        </>}
    </section>
  </div>;
}

function QualityCard({ title, quality }: { title: string; quality: MoveQuality }) {
  return <div className="border-t border-line pt-3">
    <p className="text-sm text-ink-2">{title}</p>
    <p className="notation text-2xl leading-tight">{quality.averageDrop.toFixed(2)}</p>
    <p className="text-xs text-ink-3">pawns given away a move, {quality.count} moves</p>
  </div>;
}

function hasCompleteEvaluation(game: StyleMatchGame): boolean {
  return Boolean(game.evaluation && game.moves.length > 0 && game.evaluation.points.length === game.moves.length);
}

function analyzeStyleMatch(game: StyleMatchGame, profiles: StyleProfile[], calibration: VectorCalibration): StyleMatchResult | null {
  if (!hasCompleteEvaluation(game) || !game.evaluation) return null;
  const parsed: ParsedGame = {
    id: game.id,
    playerColor: game.playerColor,
    opponentUsername: game.opponentUsername,
    opponentRating: game.opponentRating,
    playerRating: game.playerRating,
    moves: game.moves,
    clocks: game.clocks,
    clockInitialSec: game.clockInitialSec,
    clockIncrementSec: game.clockIncrementSec,
    openingName: game.openingName,
    openingEco: game.openingEco,
    result: "win",
    rated: game.rated,
    speed: game.speed,
    createdAt: game.createdAt ? new Date(game.createdAt).getTime() : null,
  };
  const evaluation: GameEval = {
    gameId: game.id,
    points: game.evaluation.points,
    evaluatedAt: new Date(game.evaluation.evaluatedAt).getTime(),
    engineVersion: game.evaluation.engineVersion,
  };
  const computed = computeGameVectorDetails(parsed, evaluation);
  const byPhase: Partial<Record<MatchPhase, PhaseResult>> = {};
  const distancesByPlayer = new Map<string, { name: string; distances: number[] }>();

  for (const phase of PHASES) {
    const vector = computed.vectors[phase];
    if (!vector) continue;
    const normalized = normalizeStyleVector(vector, calibration[phase]);
    const phaseProfiles = profiles.filter((profile) => profile.phase === phase);
    const names = new Map(phaseProfiles.map((profile) => [profile.bigshotId, profile.bigshotName]));
    const nearest = findNearestBigshots(normalized, phase, phaseProfiles);
    const closest = nearest[0] ? { ...nearest[0], name: names.get(nearest[0].bigshotId) ?? "Unknown player" } : null;
    for (const match of nearest) {
      const name = names.get(match.bigshotId) ?? "Unknown player";
      const prior = distancesByPlayer.get(match.bigshotId) ?? { name, distances: [] };
      prior.distances.push(match.distance);
      distancesByPlayer.set(match.bigshotId, prior);
    }
    byPhase[phase] = {
      phase, vector, normalized, closest,
      description: describeStyle(vector, normalized, calibration[phase]),
    };
  }

  const overall = [...distancesByPlayer.values()]
    .map((player) => ({ name: player.name, phaseCount: player.distances.length, distance: Math.sqrt(player.distances.reduce((sum, distance) => sum + distance ** 2, 0) / player.distances.length) }))
    .sort((a, b) => a.distance - b.distance)[0] ?? null;
  const quality = styleMatchMoveQuality(game);
  return { phases: PHASES.flatMap((phase) => byPhase[phase] ? [byPhase[phase]!] : []), overall, ...quality };
}

function describeStyle(vector: StyleVector, normalized: StyleVector, phaseCalibration: VectorCalibration[MatchPhase]): string[] {
  const lines: string[] = [];
  const bucket = Math.max(0, Math.min(2, Math.round(vector.pawnStructureBucket)));
  lines.push(["A closed pawn structure", "A semi-open pawn structure", "An open pawn structure"][bucket]!);
  if (normalized.evalVolatility >= 0.65) lines.push("The evaluations swung more than the library average");
  else if (normalized.evalVolatility <= -0.65) lines.push("The phase stayed more stable than the library average");
  if (normalized.materialAggression >= 0.65) lines.push("You accepted material risk more often than the library average");
  else if (normalized.materialAggression <= -0.65) lines.push("You kept material safer than the library average");
  if (vector.kingSafetyDelta >= 0.08) lines.push("Your moves generally strengthened your pawn shelter");
  else if (vector.kingSafetyDelta <= -0.08) lines.push("Your moves generally loosened your pawn shelter");
  if (lines.length === 1) {
    const stdDev = phaseCalibration.stdDevs.pieceActivityDifferential;
    const activityZ = stdDev > 0 ? (vector.pieceActivityDifferential - phaseCalibration.means.pieceActivityDifferential) / stdDev : 0;
    lines.push(activityZ >= 0.65 ? "Your piece choices often matched the engine’s top move" : activityZ <= -0.65 ? "Your piece choices diverged from the engine’s top move more often" : "Your piece activity sat near the library average");
  }
  return lines.slice(0, 2);
}

function styleMatchMoveQuality(game: StyleMatchGame): Pick<StyleMatchResult, "qualityByPhase" | "pressure"> {
  const phaseSamples = new Map<MatchPhase, number[]>();
  const pressured: number[] = [];
  const other: number[] = [];
  const points = new Map(game.evaluation!.points.map((point) => [point.ply, point]));
  const pressureLimit = Math.max(10, (game.clockInitialSec ?? 0) * 0.1);

  for (let ply = 0; ply < game.moves.length; ply++) {
    const mover = ply % 2 === 0 ? "white" : "black";
    if (mover !== game.playerColor) continue;
    const point = points.get(ply);
    if (!point || point.cpBefore === null || point.cpAfter === null) continue;
    const drop = Math.max(0, point.cpBefore - point.cpAfter) / 100;
    const phase = phaseForPly(ply);
    phaseSamples.set(phase, [...(phaseSamples.get(phase) ?? []), drop]);
    const remaining = game.clocks?.[ply];
    if (typeof remaining !== "number") continue;
    (remaining / 100 <= pressureLimit ? pressured : other).push(drop);
  }

  const summarize = (samples: number[]): MoveQuality | null => samples.length < 2 ? null : {
    averageDrop: samples.reduce((sum, value) => sum + value, 0) / samples.length,
    steadyRate: samples.filter((value) => value <= 0.5).length / samples.length,
    count: samples.length,
  };
  const qualityByPhase = Object.fromEntries(PHASES.flatMap((phase) => {
    const summary = summarize(phaseSamples.get(phase) ?? []);
    return summary ? [[phase, summary]] : [];
  })) as Partial<Record<MatchPhase, MoveQuality>>;
  const pressureSummary = summarize(pressured);
  const otherSummary = summarize(other);
  return { qualityByPhase, pressure: pressureSummary && otherSummary ? { pressured: pressureSummary, other: otherSummary } : null };
}

function phaseForPly(ply: number): MatchPhase {
  if (ply < MATCHING_CONFIG.PLY_CUTOFFS.openingEnd) return "opening";
  if (ply < MATCHING_CONFIG.PLY_CUTOFFS.middlegameEnd) return "middlegame";
  return "endgame";
}

function pressureTakeaway(pressured: MoveQuality, other: MoveQuality): string {
  const difference = pressured.averageDrop - other.averageDrop;
  if (difference <= -0.05) return "In this game, your evaluated moves held up better under the lower clock than with more time.";
  if (difference >= 0.05) return "In this game, your estimated evaluation drops were larger under the lower clock; those moments are useful to review.";
  return "In this game, your estimated move quality was similar in the lower-clock and more-time groups.";
}

function phaseQualityTakeaway(qualityByPhase: Partial<Record<MatchPhase, MoveQuality>>): string | null {
  const phases = PHASES.flatMap((phase) => qualityByPhase[phase] ? [{ phase, quality: qualityByPhase[phase]! }] : []);
  if (!phases.length) return null;
  const mostSteady = [...phases].sort((a, b) => a.quality.averageDrop - b.quality.averageDrop)[0]!;
  const mostDifficult = [...phases].sort((a, b) => b.quality.averageDrop - a.quality.averageDrop)[0]!;
  if (mostSteady.phase === mostDifficult.phase) return `Your ${mostSteady.phase} was the most stable phase with enough evaluated moves.`;
  return `Most stable phase in this game: ${mostSteady.phase}. Largest average evaluation drops: ${mostDifficult.phase}.`;
}
