"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import type { Key } from "chessground/types";
import ChessgroundBoard from "./ChessgroundBoard";
import BoardTransition from "@/components/ui/BoardTransition";
import GameReplay from "./GameReplay";
import NearMisses from "./NearMisses";
import PositionSpar from "./PositionSpar";
import Disclosure from "@/components/ui/Disclosure";
import { useMaia } from "@/lib/ui/useMaia";
import { rerankMoves } from "@/lib/maia/rerank";
import { evalFen, evalFenMultiPv, type EvalResult } from "@/lib/eval/stockfishEngine";
import type { OpponentFeatures } from "@/lib/lichess/opponentFeatures";
import type { GhostMoment } from "@/lib/ghost/getGhostMoment";
import type { NearMissItem } from "@/lib/ghost/getNearMisses";
import Button from "@/components/ui/Button";
import Overlay from "@/components/ui/Overlay";
import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";
import { generateEngineBaseline, generateMaiaVsEngine } from "@/lib/ghost/generateProgression";
import { getCachedProgression, putCachedProgression, type CachedProgression, type ProgressionLine } from "@/lib/ghost/progressionCache";

type ProgressionContent = Omit<CachedProgression, "key" | "version" | "generatedAt">;

const NEUTRAL_FEATURES: OpponentFeatures = {
  username: "", gamesAnalyzed: 0, mostCommonOpenings: [], queenTradeRate: 0.5,
  aggressionIndex: 0.5, avgRating: null, fetchedAt: 0,
};

interface ReplayLine {
  label: string;
  san: string | null;
  fen: string | null;
  detail: string | null;
  playerEval: PlayerPerspectiveEval | null;
  from?: Key;
  to?: Key;
}

interface PlayerPerspectiveEval {
  cp: number | null;
  mate: number | null;
}

function playerPerspectiveEval(result: EvalResult | null, fen: string, playerColor: "white" | "black"): PlayerPerspectiveEval | null {
  if (!result || (result.cp === null && result.mate === null)) return null;
  const turn = fen.split(" ")[1] === "b" ? "black" : "white";
  const sign = turn === playerColor ? 1 : -1;
  return {
    cp: result.cp === null ? null : result.cp * sign,
    mate: result.mate === null ? null : result.mate * sign,
  };
}

function formatPlayerEval(score: PlayerPerspectiveEval | null): string {
  if (!score) return "Evaluation unavailable";
  if (score.mate !== null) {
    if (score.mate === 0) return "Checkmate position";
    return `Mate in ${Math.abs(score.mate)} ${score.mate > 0 ? "for you" : "against you"}`;
  }
  if (score.cp === null) return "Evaluation unavailable";
  const pawns = score.cp / 100;
  return `${pawns > 0 ? "+" : ""}${pawns.toFixed(2)} pawns for you`;
}

function comparePlayerEvals(played: PlayerPerspectiveEval | null, engine: PlayerPerspectiveEval | null): string {
  if (!played || !engine) return "Played-vs-Stockfish comparison unavailable.";
  if (played.mate !== null || engine.mate !== null) {
    return "Mate score present; a centipawn delta would be misleading. Compare the normalized mate results above.";
  }
  if (played.cp === null || engine.cp === null) return "Played-vs-Stockfish comparison unavailable.";
  const delta = engine.cp - played.cp;
  if (Math.abs(delta) < 5) return "Stockfish and your move have nearly the same resulting evaluation.";
  return delta > 0
    ? `Stockfish's move improves the resulting evaluation by ${(delta / 100).toFixed(2)} pawns.`
    : `Your move's resulting evaluation is ${(-delta / 100).toFixed(2)} pawns better at this search depth.`;
}

type BoardSquare = Key;

function lineFromUci(fenBefore: string, uci: string | null): { san: string; fen: string; from: BoardSquare; to: BoardSquare } | null {
  if (!uci || uci.length < 4) return null;
  const chess = new Chess(fenBefore);
  try {
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
    return move ? { san: move.san, fen: chess.fen(), from: move.from as BoardSquare, to: move.to as BoardSquare } : null;
  } catch {
    return null;
  }
}

function replayLine(fenBefore: string, san: string): string | null {
  const chess = new Chess(fenBefore);
  try { return chess.move(san) ? chess.fen() : null; } catch { return null; }
}

function lineFromSan(fenBefore: string, san: string): { fen: string; from: BoardSquare; to: BoardSquare } | null {
  const chess = new Chess(fenBefore);
  try {
    const move = chess.move(san);
    return move ? { fen: chess.fen(), from: move.from as BoardSquare, to: move.to as BoardSquare } : null;
  } catch { return null; }
}

function positionAtPly(moves: string[], ply: number): { fen: string; invalidPly: number | null } {
  const chess = new Chess();
  for (let index = 0; index < ply; index++) {
    try {
      if (!chess.move(moves[index])) return { fen: chess.fen(), invalidPly: index };
    } catch { return { fen: chess.fen(), invalidPly: index }; }
  }
  return { fen: chess.fen(), invalidPly: null };
}

function continuationPlyLabel(startingFen: string, ply: number, playerColor: "white" | "black") {
  const fields = startingFen.split(" ");
  let fullmove = Number.parseInt(fields[5] ?? "1", 10) || 1;
  let color: "white" | "black" = fields[1] === "b" ? "black" : "white";
  for (let index = 0; index < ply; index++) {
    if (color === "black") fullmove++;
    color = color === "white" ? "black" : "white";
  }
  return `${fullmove}${color === "black" ? "..." : "."} ${color === playerColor ? "You" : "Opponent"}`;
}

export default function GhostReplay({ moment, nearMisses }: { moment: GhostMoment; nearMisses: NearMissItem[] }) {
  const { infer } = useMaia(true);
  const [lines, setLines] = useState<ReplayLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSpar, setShowSpar] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [autopsyOpen, setAutopsyOpen] = useState(false);
  const [progression, setProgression] = useState<ProgressionContent | null>(null);
  const [progressionStage, setProgressionStage] = useState<string | null>(null);
  const [progressionError, setProgressionError] = useState<string | null>(null);
  const [progressionNotice, setProgressionNotice] = useState<string | null>(null);
  const [progressionFeedbackKey, setProgressionFeedbackKey] = useState<string | null>(null);
  const [activeProgressionLine, setActiveProgressionLine] = useState<ProgressionLine | null>(null);
  const [sparFromProgressionFen, setSparFromProgressionFen] = useState<string | null>(null);
  const progressionRequestRef = useRef(0);
  const continuationRequestedRef = useRef(false);
  const [currentPly, setCurrentPly] = useState(moment.ply);
  const { fen: currentFen, invalidPly } = useMemo(() => positionAtPly(moment.moves, currentPly), [moment.moves, currentPly]);
  const currentSan = moment.moves[currentPly] ?? null;
  const isGameFinished = currentPly >= moment.moves.length;
  const predictionsAgree = Boolean(lines?.[1]?.san && lines[1].san === lines[2]?.san);
  const movingColor = currentFen.split(" ")[1] === "b" ? "black" : "white";
  const maiaRating = movingColor === moment.playerColor ? moment.playerRating : moment.opponentRating;
  const opponentRating = movingColor === moment.playerColor ? moment.opponentRating : moment.playerRating;
  const continuationPositionKey = `${moment.gameId}:${currentPly}:${currentFen}:${maiaRating ?? "default"}`;
  const showProgressionFeedback = progressionFeedbackKey === continuationPositionKey;
  const currentProgressionStage = showProgressionFeedback ? progressionStage : null;
  const currentProgressionError = showProgressionFeedback ? progressionError : null;
  const currentProgressionNotice = showProgressionFeedback ? progressionNotice : null;
  const visibleProgression = progression?.ply === currentPly && progression.startingFen === currentFen ? progression : null;

  function navigateToPly(ply: number) {
    setActiveProgressionLine(null);
    setCurrentPly(ply);
  }

  useEffect(() => () => { progressionRequestRef.current++; }, []);

  const generateContinuation = useCallback(async (force = false) => {
    if (currentPly >= moment.moves.length || new Chess(currentFen).isGameOver()) return;
    const request = ++progressionRequestRef.current;
    const startingPly = currentPly;
    const startingFen = currentFen;
    const predictedColor = movingColor;
    const predictedRating = maiaRating;
    const otherRating = opponentRating;
    setProgressionFeedbackKey(continuationPositionKey);
    setProgressionStage(force ? "Regenerating the continuation…" : "Checking this browser for a saved continuation…");
    setProgressionError(null);
    setProgressionNotice(null);
    try {
      const cached = force ? null : await getCachedProgression(moment.gameId, startingPly).catch(() => null);
      if (request !== progressionRequestRef.current) return;
      if (cached && cached.startingFen === startingFen && cached.userRating === predictedRating) {
        setProgression(cached);
        setProgressionNotice("Loaded from this browser’s saved continuations.");
        setProgressionStage(null);
        return;
      }

      setProgression(null);
      setProgressionStage("Generating Stockfish baseline…");
      const engineLine = await generateEngineBaseline(startingFen, moment.playerColor);
      if (request !== progressionRequestRef.current) return;
      setProgressionStage("Generating Maia prediction and Stockfish replies…");
      const maiaLine = await generateMaiaVsEngine(
        startingFen,
        predictedColor,
        predictedRating,
        otherRating,
        infer,
        moment.playerColor,
      );
      if (request !== progressionRequestRef.current) return;

      const generated = {
        gameId: moment.gameId,
        ply: startingPly,
        startingFen,
        userRating: predictedRating,
        lines: [engineLine, maiaLine] as [ProgressionLine, ProgressionLine],
      };
      setProgression(generated);
      setProgressionStage("Saving this continuation on this device…");
      try {
        await putCachedProgression(generated);
        setProgressionNotice("Saved in this browser. Continuations do not sync across devices.");
      } catch {
        setProgressionNotice("Continuation generated, but this browser could not save a local copy.");
      }
      if (request === progressionRequestRef.current) setProgressionStage(null);
    } catch (err) {
      if (request !== progressionRequestRef.current) return;
      setProgressionError(err instanceof Error ? err.message : "Could not generate a continuation.");
      setProgressionStage(null);
    }
  }, [continuationPositionKey, currentFen, currentPly, infer, maiaRating, moment.gameId, moment.moves.length, moment.playerColor, movingColor, opponentRating]);

  useEffect(() => {
    const request = ++progressionRequestRef.current;
    let cancelled = false;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    if (currentPly >= moment.moves.length || new Chess(currentFen).isGameOver()) return () => { cancelled = true; };

    void getCachedProgression(moment.gameId, currentPly).then((cached) => {
      if (cancelled || request !== progressionRequestRef.current) return;
      if (cached && cached.startingFen === currentFen && cached.userRating === maiaRating) {
        setProgression(cached);
        setProgressionFeedbackKey(continuationPositionKey);
        setProgressionStage(null);
        setProgressionError(null);
        setProgressionNotice("Loaded from this browser’s saved continuations.");
      } else if (continuationRequestedRef.current) {
        debounceTimer = setTimeout(() => {
          if (!cancelled && request === progressionRequestRef.current) void generateContinuation(false);
        }, 250);
      }
    }).catch(() => {
      if (!cancelled && request === progressionRequestRef.current && continuationRequestedRef.current) {
        debounceTimer = setTimeout(() => {
          if (!cancelled && request === progressionRequestRef.current) void generateContinuation(false);
        }, 250);
      }
    });
    return () => {
      cancelled = true;
      if (debounceTimer) clearTimeout(debounceTimer);
    };
  }, [continuationPositionKey, currentFen, currentPly, generateContinuation, maiaRating, moment.gameId, moment.moves.length]);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setLines(null);
      setError(null);
      if (currentPly >= moment.moves.length) return;
      const maiaPromise = infer(currentFen, maiaRating, opponentRating).then((inference) =>
        rerankMoves({ fen: currentFen, logitsMaia: inference.logitsMaia, opponentFeatures: NEUTRAL_FEATURES })
      );
      const [stockfishResult, maiaResult] = await Promise.allSettled([
        evalFenMultiPv(currentFen, 1),
        maiaPromise,
      ]);
      if (cancelled) return;

      const playedFen = currentSan ? replayLine(currentFen, currentSan) : null;
      const playedMove = currentSan ? lineFromSan(currentFen, currentSan) : null;
      const stockfish = stockfishResult.status === "fulfilled" ? stockfishResult.value[0] : null;
      const sfMove = lineFromUci(currentFen, stockfish?.uci ?? null);
      const maia = maiaResult.status === "fulfilled" ? maiaResult.value.baseTopMove : null;
      const maiaMove = lineFromUci(currentFen, maia?.uci ?? null);
      const issues = [
        stockfishResult.status === "rejected" ? "Stockfish unavailable" : null,
        maiaResult.status === "rejected"
          ? `Maia unavailable: ${maiaResult.reason instanceof Error ? maiaResult.reason.message : String(maiaResult.reason)}`
          : null,
      ].filter(Boolean).join("; ");
      const positionFens = [playedFen, sfMove?.fen ?? null, maiaMove?.fen ?? null];
      const positionEvals = await Promise.allSettled([
        positionFens[0] ? evalFen(positionFens[0]) : Promise.resolve(null),
        positionFens[1] ? evalFen(positionFens[1]) : Promise.resolve(null),
        positionFens[2] ? evalFen(positionFens[2]) : Promise.resolve(null),
      ]);
      if (cancelled) return;
      const scoreAt = (index: number) => {
        const result = positionEvals[index];
        const fen = positionFens[index];
        return fen && result.status === "fulfilled"
          ? playerPerspectiveEval(result.value, fen, moment.playerColor)
          : null;
      };
      const playedEval = scoreAt(0);
      const stockfishEval = scoreAt(1);
      const maiaEval = scoreAt(2);
      setLines([
        { label: "You", san: currentSan, fen: playedFen, playerEval: playedEval, detail: `Stockfish after move: ${formatPlayerEval(playedEval)}.${currentPly === moment.ply ? ` ${moment.cpLoss === null ? "Saved analysis recorded a forced-mate evaluation change." : `Saved analysis recorded ${Math.round(moment.cpLoss)} cp loss.`}` : ""}`, from: playedMove?.from, to: playedMove?.to },
        { label: "Stockfish", san: sfMove?.san ?? null, fen: sfMove?.fen ?? null, playerEval: stockfishEval, detail: `Stockfish after move: ${formatPlayerEval(stockfishEval)}.`, from: sfMove?.from, to: sfMove?.to },
        { label: `A typical ${maiaRating ?? "unknown"}-rated player`, san: maiaMove?.san ?? null, fen: maiaMove?.fen ?? null, playerEval: maiaEval, detail: maia ? `Base Maia predicts this move; Stockfish after the predicted move: ${formatPlayerEval(maiaEval)}.` : issues || "No legal Maia choice available", from: maiaMove?.from, to: maiaMove?.to },
      ]);
      if (playedEval && stockfishEval) {
        setLines((current) => current?.map((line, index) => index === 0
          ? { ...line, detail: `${line.detail} ${comparePlayerEvals(playedEval, stockfishEval)}` }
          : line) ?? current);
      }
      const unavailableEvaluations = positionEvals.some((result, index) =>
        positionFens[index] !== null && result.status === "rejected"
      );
      const visibleIssues = [issues, unavailableEvaluations ? "One or more resulting-position evaluations are unavailable" : null]
        .filter(Boolean).join("; ");
      if (visibleIssues) setError(visibleIssues);
    }

    void run().catch((err: unknown) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Ghost replay failed to load.");
    });
    return () => { cancelled = true; };
  }, [moment, infer, currentFen, currentPly, currentSan, maiaRating, opponentRating]);

  return <div>
    {error && <p role="status" className="mb-4 text-sm text-warn">{error}. Available lines are shown below.</p>}
    {invalidPly !== null && <p role="status" className="mb-3 text-xs text-warn">The saved move list is invalid at ply {invalidPly + 1}; replay stops before that move.</p>}
    <div>
      <Card as="nav" aria-label="Game move navigation" className="board-fit mb-1 flex items-center justify-between !bg-transparent !p-0">
        <span className="notation text-sm">{currentPly === moment.moves.length ? "End of the game" : `Move ${Math.floor(currentPly / 2) + 1}, ${movingColor} to move`}</span>
        <span className="flex gap-1">
          <Button type="button" variant="ghost" onClick={() => navigateToPly(Math.max(0, currentPly - 1))} disabled={currentPly === 0} aria-label="Previous move">←</Button>
          <Button type="button" variant="ghost" onClick={() => navigateToPly(Math.min(moment.moves.length, currentPly + 1))} disabled={currentPly >= moment.moves.length} aria-label="Next move">→</Button>
        </span>
      </Card>
      <BoardTransition><div className="board-fit overflow-hidden rounded-lg">
        <ChessgroundBoard fen={currentFen} orientation={moment.playerColor}
          ghostLayers={isGameFinished || !lines ? undefined : [
            ...(lines[1]?.fen ? [{ fen: lines[1].fen, tint: "#2474b8", label: "Stockfish" }] : []),
            ...(lines[2]?.fen && lines[2].fen !== lines[1]?.fen ? [{ fen: lines[2].fen, tint: "#9a3fb0", label: "Maia" }] : []),
          ]}
          ghostArrows={isGameFinished || !lines ? undefined : [
            ...(lines[1]?.from && lines[1]?.to ? [{ from: lines[1].from, to: lines[1].to, tint: "#2474b8", label: "Stockfish" }] : []),
            ...(lines[2]?.from && lines[2]?.to ? [{ from: lines[2].from, to: lines[2].to, tint: "#9a3fb0", label: "Maia" }] : []),
          ]} />
      </div></BoardTransition>
      {isGameFinished ? <p role="status" className="mt-3 text-sm text-ink-2">The game ended here.</p>
        : !lines ? <p role="status" className="mt-3 text-sm text-ink-2">Working out the best move…</p> : <>
      <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <p className="text-steel"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm bg-steel" />Stockfish: <strong>{lines[1]?.san ?? "unavailable"}</strong></p>
        <p className="text-plum"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm bg-plum" />Usual at {maiaRating ?? "your rating"}: <strong>{lines[2]?.san ?? "unavailable"}</strong></p>
      </div>
      <p className="mt-2 text-xs text-ink-3">{currentSan ? `${movingColor === moment.playerColor ? "You" : moment.opponentUsername} played ${currentSan}.` : "The game ended here."} {predictionsAgree ? "Stockfish and Maia both choose this move." : "The blue arrow is Stockfish's move. The purple arrow is what Maia expects from a player at this rating."}</p>
      {!isGameFinished && <div className="mt-3 flex justify-end">
        <span className="flex gap-2">
          {currentPly === moment.ply && <Button type="button" onClick={() => setAutopsyOpen(true)}>Share this moment</Button>}
          <Button type="button" onClick={() => setCompareOpen(true)}>Compare side by side</Button>
        </span>
      </div>}
      </>}
    </div>
    {autopsyOpen && <Overlay className="ghost-share-overlay" label="Share this moment" onClose={() => setAutopsyOpen(false)}>
        <Card as="section" variant="muted" className="mx-auto my-4 max-w-3xl bg-sheet p-5 text-ink shadow-lift sm:p-8">
          <div className="mb-5 flex justify-end gap-2 ghost-share-controls">
            <Button type="button" onClick={() => window.print()} variant="primary">Print / save PDF</Button>
            <Button type="button" onClick={() => setAutopsyOpen(false)}>Close</Button>
          </div>
          <article className="ghost-autopsy-card grid gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(14rem,0.8fr)] sm:items-center">
            <div>
              <h2 className="mt-3 text-3xl font-semibold">The moment it went wrong</h2>
              <p className="mt-2 text-sm text-ink-2">Move {Math.floor(moment.ply / 2) + 1} against {moment.opponentUsername}</p>
              <div className="mt-6 border-t border-line pt-4">
                <p className="text-xs text-ink-3">Played move</p>
                <p className="mt-1 notation text-xl">{moment.playedSan}</p>
                <p className="mt-4 text-xs text-ink-3">Saved evaluation loss</p>
                <p className="mt-1 text-2xl font-semibold text-warn">{moment.cpLoss === null
                  ? moment.mateAfter !== null && moment.mateAfter < 0
                    ? `Mate in ${Math.abs(moment.mateAfter)} against you`
                    : moment.mateBefore !== null && moment.mateBefore > 0
                      ? `Missed mate in ${moment.mateBefore}`
                      : "Mate evaluation changed"
                  : `${Math.round(moment.cpLoss)} cp`}</p>
                <p className="mt-4 text-xs text-steel">Stockfish: {lines?.[1]?.san ?? "Unavailable"}</p>
                <p className="mt-1 text-xs text-plum">Maia: {lines?.[2]?.san ?? "Unavailable"} <span className="text-ink-3">(behavior prediction)</span></p>
              </div>
            </div>
            <div className="mx-auto w-full max-w-[21rem]">
              <ChessgroundBoard fen={moment.fenBefore} orientation={moment.playerColor}
                ghostLayers={[
                  ...(lines?.[1]?.fen ? [{ fen: lines[1].fen, tint: "#2474b8", label: "Stockfish" }] : []),
                  ...(lines?.[2]?.fen && lines[2].fen !== lines[1]?.fen ? [{ fen: lines[2].fen, tint: "#9a3fb0", label: "Maia" }] : []),
                ]}
                ghostArrows={[
                  ...(lines?.[1]?.from && lines[1]?.to ? [{ from: lines[1].from, to: lines[1].to, tint: "#2474b8", label: "Stockfish" }] : []),
                  ...(lines?.[2]?.from && lines[2]?.to ? [{ from: lines[2].from, to: lines[2].to, tint: "#9a3fb0", label: "Maia" }] : []),
                ]} />
            </div>
          </article>
          <p className="mt-6 border-t border-line pt-4 text-2xs text-ink-3">Stockfish is an engine recommendation. Maia is a rating-conditioned behavior prediction.</p>
        </Card>
      </Overlay>}
    {compareOpen && <Overlay className="ghost-share-overlay" labelledBy="ghost-compare-title" onClose={() => setCompareOpen(false)}>
        <Card as="section" variant="muted" className="mx-auto my-8 max-w-6xl bg-sheet p-4 shadow-lift sm:p-6">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
            <div><h2 id="ghost-compare-title" className="text-sm font-medium text-ink">Three moves from here</h2><p className="mt-1 text-xs text-ink-3">Compare the resulting positions from your perspective. Maia is a typical player at the shown rating, not your specific opponent.</p></div>
            <span className="flex gap-2 ghost-share-controls"><Button type="button" onClick={() => window.print()} variant="primary">Print / save PDF</Button><Button type="button" onClick={() => setCompareOpen(false)}>Close</Button></span>
          </div>
          <Card as="nav" aria-label="Game move navigation" className="mb-4 flex items-center justify-between px-3 py-2">
            <span className="notation text-sm">{currentPly === moment.moves.length ? "End of the game" : `Move ${Math.floor(currentPly / 2) + 1}, ${movingColor} to move`}</span>
            <span className="flex gap-1">
              <Button type="button" variant="ghost" onClick={() => navigateToPly(Math.max(0, currentPly - 1))} disabled={currentPly === 0} aria-label="Previous move">←</Button>
              <Button type="button" variant="ghost" onClick={() => navigateToPly(Math.min(moment.moves.length, currentPly + 1))} disabled={currentPly >= moment.moves.length} aria-label="Next move">→</Button>
            </span>
          </Card>
          {isGameFinished ? <>
            <div className="mx-auto max-w-[35rem]"><ChessgroundBoard fen={currentFen} orientation={moment.playerColor} /></div>
            <p role="status" className="py-6 text-center text-sm text-ink-2">Game finished. There are no next moves to predict from this position.</p>
          </> : !lines ? <p className="py-12 text-center text-sm text-ink-2">Working out the best move…</p> : <>
          <div className="ghost-compare-start-board mx-auto mb-5 max-w-[35rem]">
            <ChessgroundBoard fen={currentFen} orientation={moment.playerColor}
              ghostLayers={[
                ...(lines[1]?.fen ? [{ fen: lines[1].fen, tint: "#2474b8", label: "Stockfish" }] : []),
                ...(lines[2]?.fen && lines[2].fen !== lines[1]?.fen ? [{ fen: lines[2].fen, tint: "#9a3fb0", label: "Maia" }] : []),
              ]}
              ghostArrows={[
                ...(lines[1]?.from && lines[1]?.to ? [{ from: lines[1].from, to: lines[1].to, tint: "#2474b8", label: "Stockfish" }] : []),
                ...(lines[2]?.from && lines[2]?.to ? [{ from: lines[2].from, to: lines[2].to, tint: "#9a3fb0", label: "Maia" }] : []),
              ]} />
          </div>
          <div className="ghost-compare-lines grid gap-4 md:grid-cols-3">
            {lines.map((line, index) => <Card key={line.label} variant="muted" className={`p-3 ${index === 2 ? "ghost-compare-maia" : ""}`}>
              <p className="text-xs text-ink-2">{line.label}</p>
              {line.fen ? <div className="mt-2"><ChessgroundBoard fen={line.fen} orientation={moment.playerColor} /></div> : <p className="mt-2 aspect-square content-center text-xs text-ink-3">Unavailable</p>}
              <p className="mt-2 notation text-sm text-ink">{line.san ?? "—"}</p>
              {line.detail && <p className="mt-1 text-xs text-ink-2">{line.detail}</p>}
              {index === 2 && <p className="mt-1 text-2xs text-plum">Behavior prediction, not an engine evaluation.</p>}
            </Card>)}
          </div>
          <SharedEvalBar lines={lines} />
          </>}
        </Card>
      </Overlay>}

    <div className="mt-5 flex flex-wrap gap-3">
      <Button type="button" variant="primary" size="md" onClick={() => setShowSpar((shown) => !shown)} aria-expanded={showSpar}>
        {showSpar ? "Stop playing" : "Play this position"}
      </Button>
      <Button href={`/dashboard/games/${encodeURIComponent(moment.gameId)}?ply=${currentPly}`}>Open the full game</Button>
    </div>

    <Disclosure className="mt-7" title="How it could have gone on">
      <div className="max-w-2xl">
        <p className="text-sm text-ink-2">See the next three moves two ways: with best play, and as someone at your rating would play it.</p>
      </div>
      {!isGameFinished && <Button type="button" variant="primary" className="mt-4" onClick={() => { continuationRequestedRef.current = true; void generateContinuation(!!visibleProgression); }} disabled={currentProgressionStage !== null} disabledCursor="wait">
        {currentProgressionStage ? "Working…" : visibleProgression ? "Work it out again" : "Show the next three moves"}
      </Button>}
      {isGameFinished && <p className="mt-4 text-xs text-ink-2">Game finished. There are no next moves to continue from this position.</p>}
      {currentProgressionStage && <p className="mt-2 text-xs text-ink-2" role="status" aria-live="polite">{currentProgressionStage}</p>}
      {currentProgressionError && <p className="mt-2 text-xs text-warn" role="alert">{currentProgressionError}</p>}
      {currentProgressionNotice && <p className="mt-2 text-xs text-ink-3" role="status">{currentProgressionNotice}</p>}

      {visibleProgression && <div className="mt-5 space-y-3">
        {visibleProgression.lines.map((line) => <Button key={line.id} type="button" variant="secondary" size="md" onClick={() => setActiveProgressionLine(line)} disabled={line.moves.length === 0} className="!flex !h-auto !w-full !justify-start !whitespace-normal !text-left">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-ink">{line.label}</span>
            {line.decisive && <Pill variant="primary">Decisive evaluation in line</Pill>}
          </span>
          <span className="mt-1 block text-xs leading-5 text-ink-3">{line.description}</span>
          <span className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label={`${line.moves.length}-ply continuation timeline`}>
            {line.moves.map((move, index) => <span key={`${index}-${move.uci}`} className={`min-w-14 rounded-lg border px-2 py-1.5 text-center notation text-xs text-ink ${line.decisiveAtPly === index + 1 ? "border-warn/40 bg-warn-wash" : "border-line bg-ink/5"}`} style={{ opacity: index < 2 ? 1 : index < 4 ? 0.8 : 0.5 }}>
              <span className="block text-2xs text-ink-3">{continuationPlyLabel(visibleProgression.startingFen, index, moment.playerColor)}</span>{move.san}
              {line.decisiveAtPly === index + 1 && <span className="mt-1 block text-2xs text-warn">Decisive</span>}
            </span>)}
          </span>
          {line.decisiveAtPly === 0 && <span className="mt-2 block text-2xs text-warn">{line.decisiveNote ?? "Position already decisive before this line."}</span>}
          {line.decisiveAtPly !== null && line.decisiveAtPly > 0 && line.decisiveNote && <span className="mt-2 block text-2xs text-warn">{line.decisiveNote}</span>}
          {line.stopReason && <span className={`mt-2 block text-2xs ${line.decisive ? "text-warn" : "text-ink-3"}`}>{line.stopReason}</span>}
        </Button>)}
        <p className="text-2xs text-ink-3">Predictions degrade the further they run from the actual game. Move tiles fade to show that uncertainty.</p>
        <p className="text-2xs text-ink-3">Generated continuations are saved in this browser only and do not sync across devices.</p>
      </div>}
    </Disclosure>

    <NearMisses items={nearMisses} />

    {activeProgressionLine && visibleProgression && <Overlay labelledBy="progression-review-title" onClose={() => setActiveProgressionLine(null)}>
        <Card as="section" variant="muted" className="mx-auto my-5 max-w-6xl bg-sheet p-4 shadow-lift sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 id="progression-review-title" className="text-base font-medium text-ink">{activeProgressionLine.label}</h2>
              <p className="mt-1 text-xs text-ink-2">{activeProgressionLine.description}</p>
              {activeProgressionLine.id === "maia" && <p className="mt-1 text-2xs text-plum">Maia behavior prediction, not a recorded game or certainty about how you would play.</p>}
            </div>
            <Button type="button" onClick={() => setActiveProgressionLine(null)}>Close</Button>
          </div>
          <GameReplay
            gameId={`${moment.gameId}-${currentPly}-continuation-${activeProgressionLine.id}`}
            moves={activeProgressionLine.moves.map((move) => move.san)}
            pgn={activeProgressionLine.pgn}
            flags={[]}
            evalPoints={[]}
            playerColor={movingColor}
            maiaRating={opponentRating}
            humanRating={maiaRating}
            opponentUsername={moment.opponentUsername}
            effectiveRatingFires={moment.effectiveRatingFires}
            initialFen={visibleProgression.startingFen}
            showSparControls={false}
          />
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-2xs text-ink-3">Stockfish evaluations use browser-side analysis. Maia&apos;s moves are rating-conditioned behavioral predictions.</p>
            <Button type="button" variant="primary" size="md" onClick={() => {
              const finalMove = activeProgressionLine.moves[activeProgressionLine.moves.length - 1];
              setSparFromProgressionFen(finalMove?.fen ?? visibleProgression.startingFen);
              setActiveProgressionLine(null);
            }}>Spar from this position</Button>
          </div>
        </Card>
      </Overlay>}
    {sparFromProgressionFen && <div className="mt-5"><PositionSpar key={sparFromProgressionFen} fen={sparFromProgressionFen} humanColor={moment.playerColor} maiaRating={moment.opponentRating} humanRating={moment.playerRating} opponentUsername={moment.opponentUsername} effectiveRatingFires={moment.effectiveRatingFires} resolution={null} showPreviewBoard={false} autoStart /></div>}
    {showSpar && <div className="mt-5"><PositionSpar fen={currentFen} humanColor={moment.playerColor} maiaRating={moment.opponentRating} humanRating={moment.playerRating} opponentUsername={moment.opponentUsername} effectiveRatingFires={moment.effectiveRatingFires} resolution={currentPly === moment.ply ? { gameId: moment.gameId, ply: moment.ply } : null} showPreviewBoard={false} /></div>}
  </div>;
}

function SharedEvalBar({ lines }: { lines: ReplayLine[] }) {
  const markers = [
    { label: "You", line: lines[0], color: "var(--flag)" },
    { label: "Typical player", line: lines[2], color: "var(--plum)" },
    { label: "Stockfish", line: lines[1], color: "var(--steel)" },
  ];
  const position = (score: PlayerPerspectiveEval | null) => {
    if (!score) return null;
    const cp = score.cp ?? (score.mate === null ? null : score.mate > 0 ? 1000 : -1000);
    return cp === null ? null : Math.max(0, Math.min(100, (Math.max(-1000, Math.min(1000, cp)) + 1000) / 2000 * 100));
  };
  return <Card className="mt-5" aria-label="Resulting position evaluation comparison">
    <div className="flex items-center justify-between gap-3 text-2xs text-ink-3"><span>Worse for you</span><span>From your side</span><span>Better for you</span></div>
    <div className="relative mt-4 h-8">
      <div className="absolute inset-x-0 top-3 h-2 rounded-lg" style={{ background: "var(--well)" }} />
      <div className="absolute bottom-0 left-1/2 top-1 w-px bg-ink/15" />
      {markers.map(({ label, line, color }) => {
        const left = position(line?.playerEval ?? null);
        return left === null ? null : <span key={label} className="absolute top-0 z-10 h-8 w-0.5" style={{ left: `${left}%`, backgroundColor: color }} title={`${label}: ${formatPlayerEval(line?.playerEval ?? null)}`} />;
      })}
    </div>
    <div className="mt-2 grid grid-cols-3 gap-2 text-2xs">
      {markers.map(({ label, line, color }) => <p key={label} className="truncate" style={{ color }}>{label}: {formatPlayerEval(line?.playerEval ?? null)}</p>)}
    </div>
  </Card>;
}
