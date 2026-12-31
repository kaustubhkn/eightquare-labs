"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Chess } from "chess.js";
import type { Key } from "chessground/types";
import PositionSpar from "./PositionSpar";
import ChessgroundBoard from "./ChessgroundBoard";
import Board3D from "@/components/board3d/Board3D";
import ComparePanel from "./ComparePanel";
import LiveGameContext from "./LiveGameContext";
import type { EvalPoint } from "@/types";
import Button from "@/components/ui/Button";
import Toggle from "@/components/ui/Toggle";
import BoardTransition from "@/components/ui/BoardTransition";
import GameStrip from "@/components/ui/GameStrip";
import { evalCurve, evalShare, formatPawns } from "@/lib/ui/evalCurve";

const VIEW_KEY = "eightsquare:board-view";
const VIEW_EVENT = "eightsquare:board-view-changed";
function subscribeToView(onChange: () => void) {
  window.addEventListener(VIEW_EVENT, onChange);
  return () => window.removeEventListener(VIEW_EVENT, onChange);
}
function readView() {
  try { return localStorage.getItem(VIEW_KEY) === "3d"; } catch { return false; }
}

interface ReplayFlag {
  ply: number;
  san: string;
  severity: string;
  flagType: string;
  cpLoss: number | null;
  mateBefore: number | null;
  mateAfter: number | null;
  evalConfidence: "full" | "mate_only" | "degraded" | "degraded_mate_only";
  explanation: string;
  timeSpentSec: number;
  phaseAvgSec: number;
  gamePhase: string;
  patternDescription: string | null;
  findability?: { rank: number | null; probability: number; model?: string } | null;
}

export default function GameReplay({
  gameId,
  moves,
  flags,
  evalPoints,
  playerColor,
  maiaRating,
  humanRating,
  opponentUsername,
  effectiveRatingFires,
  initialPly = 0,
  autoStartSpar = false,
  initialFen,
  pgn,
  showSparControls = true,
  persistSparResolution = true,
}: {
  gameId: string;
  moves: string[];
  flags: ReplayFlag[];
  evalPoints: EvalPoint[];
  playerColor: "white" | "black";
  maiaRating: number | null;
  humanRating: number | null;
  opponentUsername: string;
  effectiveRatingFires: boolean;
  initialPly?: number;
  autoStartSpar?: boolean;
  initialFen?: string;
  pgn?: string;
  showSparControls?: boolean;
  /** Off for games that are not in the player's account. */
  persistSparResolution?: boolean;
}) {
  const replayMoves = useMemo(() => {
    if (!pgn) return moves;
    try {
      const chess = new Chess(initialFen);
      chess.loadPgn(pgn);
      return chess.history();
    } catch {
      return moves;
    }
  }, [initialFen, moves, pgn]);
  const [ply, setPly] = useState(() => Math.max(0, Math.min(replayMoves.length, initialPly)));
  const [activeMode, setActiveMode] = useState<"review" | "compare" | "spar">(autoStartSpar ? "spar" : "review");
  const moveListRef = useRef<HTMLOListElement>(null);
  const { fen, invalidPly } = useMemo(() => {
    const chess = new Chess(initialFen);
    let invalid: number | null = null;
    for (let index = 0; index < ply; index++) {
      try {
        chess.move(replayMoves[index]);
      } catch {
        invalid = index;
        break;
      }
    }
    return { fen: chess.fen(), invalidPly: invalid };
  }, [initialFen, replayMoves, ply]);
  const flagsByPly = useMemo(() => new Map(flags.map((flag) => [flag.ply, flag])), [flags]);
  // A selected flag is a decision point: show the position before its move
  // so spar and its resolution marker refer to the same position.
  const currentFlag = flagsByPly.get(ply);
  const flaggedPlies = useMemo(() => [...new Set(flags.map((flag) => flag.ply))].sort((a, b) => a - b), [flags]);
  const scrollFlagPly = currentFlag?.ply ?? flaggedPlies[0];

  useEffect(() => {
    if (scrollFlagPly === undefined || !moveListRef.current) return;
    const list = moveListRef.current;
    const row = list.querySelector<HTMLElement>(`[data-flag-ply="${scrollFlagPly}"]`);
    if (!row) return;
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const targetTop = list.scrollTop + rowRect.top - listRect.top - list.clientHeight * 0.3;
    list.scrollTo({ top: Math.max(0, Math.min(targetTop, list.scrollHeight - list.clientHeight)), behavior: "smooth" });
  }, [scrollFlagPly]);

  function jumpToFirstFlag() {
    if (flaggedPlies.length > 0) setPly(flaggedPlies[0]);
  }

  function jumpToAdjacentFlag(direction: -1 | 1) {
    const currentFlagIndex = flaggedPlies.indexOf(ply);
    if (currentFlagIndex !== -1) {
      const target = flaggedPlies[currentFlagIndex + direction];
      if (target !== undefined) setPly(target);
      return;
    }
    const target = direction === 1
      ? flaggedPlies.find((flagPly) => flagPly >= ply)
      : [...flaggedPlies].reverse().find((flagPly) => flagPly < ply);
    if (target !== undefined) setPly(target);
  }

  const currentFlagIndex = flaggedPlies.indexOf(ply);
  const canGoToPreviousFlag = currentFlagIndex > 0 || (currentFlagIndex === -1 && flaggedPlies.some((flagPly) => flagPly < ply));
  const canGoToNextFlag = (currentFlagIndex >= 0 && currentFlagIndex < flaggedPlies.length - 1) || (currentFlagIndex === -1 && flaggedPlies.some((flagPly) => flagPly >= ply));
  const lastMoveAtPly = useMemo(() => lastMove(replayMoves, ply, initialFen), [replayMoves, ply, initialFen]);

  // Before the move the flag marks the piece; after it, the square it went to.
  const flagSquare = useMemo(() => {
    const flagged = currentFlag ? ply : flagsByPly.has(ply - 1) ? ply - 1 : null;
    if (flagged === null) return null;
    try { return flagged === ply ? new Chess(fen).move(replayMoves[flagged]!).from : lastMoveAtPly?.[1] ?? null; } catch { return null; }
  }, [currentFlag, flagsByPly, fen, ply, replayMoves, lastMoveAtPly]);
  const view3d = useSyncExternalStore(subscribeToView, readView, () => false);
  const toggleView = () => {
    try { localStorage.setItem(VIEW_KEY, view3d ? "2d" : "3d"); } catch { /* the board keeps its current view */ }
    window.dispatchEvent(new Event(VIEW_EVENT));
  };
  const curve = useMemo(() => evalCurve(evalPoints, replayMoves.length, playerColor), [evalPoints, replayMoves.length, playerColor]);
  const currentCp = curve[ply] ?? null;
  // The explanation covers both sides of the mistake: the decision, and the
  // position right after it was played.
  const shownFlag = currentFlag ?? flagsByPly.get(ply - 1);
  const betterMove = useMemo(() => {
    const uci = shownFlag ? evalPoints.find((point) => point.ply === shownFlag.ply)?.bestMoveUci : null;
    if (!shownFlag || !uci) return null;
    const chess = new Chess(initialFen);
    try {
      for (const san of replayMoves.slice(0, shownFlag.ply)) chess.move(san);
      const san = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
      return san === shownFlag.san ? null : san;
    } catch {
      return null;
    }
  }, [evalPoints, initialFen, replayMoves, shownFlag]);
  const flagBeforeCp = shownFlag ? curve[shownFlag.ply] ?? null : null;
  const flagAfterCp = shownFlag ? curve[shownFlag.ply + 1] ?? null : null;
  const moveRows = useMemo(() => Array.from({ length: Math.ceil(replayMoves.length / 2) }, (_, row) => row), [replayMoves.length]);

  // Arrow keys step through the game, F jumps between flags. Spar owns the
  // board while it is open, and form controls keep their own keys.
  const keyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    keyHandlerRef.current = (event) => {
      if (activeMode === "spar" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowLeft") setPly((value) => Math.max(0, value - 1));
      else if (event.key === "ArrowRight") setPly((value) => Math.min(replayMoves.length, value + 1));
      else if (event.key === "Home") setPly(0);
      else if (event.key === "End") setPly(replayMoves.length);
      else if (event.key.toLowerCase() === "f") jumpToAdjacentFlag(event.shiftKey ? -1 : 1);
      else return;
      event.preventDefault();
    };
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const moveButton = (index: number) => {
    const san = replayMoves[index];
    if (san === undefined) return <span />;
    const flag = flagsByPly.get(index);
    const active = activeMode === "spar" || flag ? ply === index : !currentFlag && ply === index + 1;
    const targetPly = activeMode === "spar" || flag ? index : index + 1;
    const name = `${Math.floor(index / 2) + 1}${index % 2 === 0 ? "." : "…"} ${san}`;
    return <button type="button" data-flag-ply={flag ? index : undefined} onClick={() => setPly(targetPly)} aria-current={active ? "step" : undefined}
      aria-label={`${activeMode === "spar" || flag ? "Position before" : "Go to"} ${name}${flag ? `, ${flag.severity} severity flag` : ""}`}
      className={`notation flex min-h-8 min-w-0 items-center gap-1.5 rounded px-2 text-left text-sm ${active ? "bg-ink text-paper" : "hover:bg-ink/[0.07]"}`}>
      {san}
      {flag && <span aria-hidden="true" className={`h-2.5 w-2 shrink-0 [clip-path:polygon(0_0,100%_35%,20%_70%,20%_100%,0_100%)] ${active ? "bg-current" : severityFill(flag.severity)}`} />}
    </button>;
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-6 wide:grid-cols-[minmax(0,1fr)_minmax(18rem,25rem)] short:gap-x-6">
      <section className={activeMode === "review" ? "board-fit wide:sticky wide:top-6 short:top-2" : "min-w-0"}>
        {activeMode === "review" && <>
          <div className="flex gap-2.5">
            <EvalBar cp={currentCp} />
            <BoardTransition><div className="min-w-0 flex-1">
              {view3d
                ? <Board3D fen={fen} orientation={playerColor} lastMove={lastMoveAtPly} flag={flagSquare} toppled={ply === replayMoves.length && new Chess(fen).isCheckmate() ? (fen.split(" ")[1] === "w" ? "white" : "black") : null} label={`Position ${ply === 0 ? "at the start" : `after ${Math.floor((ply - 1) / 2) + 1}${ply % 2 === 1 ? "." : "…"} ${replayMoves[ply - 1]}`}`} />
                : <div className="overflow-hidden rounded-lg"><ChessgroundBoard fen={fen} orientation={playerColor} lastMove={lastMoveAtPly} /></div>}
            </div></BoardTransition>
          </div>
          <nav aria-label="Move through the game" className="mt-3 flex items-center justify-between gap-2 pl-[1.375rem]">
            <span className="notation min-w-0 truncate text-sm text-ink-2">
              {ply === 0 ? "Start" : `${Math.floor((ply - 1) / 2) + 1}${ply % 2 === 1 ? "." : "…"} ${replayMoves[ply - 1]}`}
              {currentCp !== null && <span className="ml-3 text-ink">{formatPawns(currentCp)}</span>}
            </span>
            <span className="flex shrink-0">
              <button type="button" aria-pressed={view3d} onClick={toggleView} title={view3d ? "Show the flat board" : "Show the board in 3D"} className={`press mr-1 min-h-11 min-w-11 rounded-md text-xs font-semibold ${view3d ? "bg-ink text-paper" : "text-ink-2 hover:bg-ink/[0.07] hover:text-ink"}`}>3D</button>
              <StepButton label="Go to start" disabled={ply === 0} onClick={() => setPly(0)} path="M6 5v10M15 5l-6 5 6 5" />
              <StepButton label="Previous move" disabled={ply === 0} onClick={() => setPly((value) => Math.max(0, value - 1))} path="M12.5 5l-6 5 6 5" />
              <StepButton label="Next move" disabled={ply >= replayMoves.length} onClick={() => setPly((value) => Math.min(replayMoves.length, value + 1))} path="M7.5 5l6 5-6 5" />
              <StepButton label="Go to end" disabled={ply >= replayMoves.length} onClick={() => setPly(replayMoves.length)} path="M14 5v10M5 5l6 5-6 5" />
            </span>
          </nav>
          {invalidPly !== null && <p role="status" className="mt-2 text-xs text-warn">The saved move list breaks at half-move {invalidPly + 1}, so the replay stops there.</p>}
        </>}
        {activeMode === "compare" && <ComparePanel
          key={`${gameId}:${ply}`}
          fen={fen}
          playedSan={replayMoves[ply] ?? null}
          playerColor={playerColor}
          maiaRating={maiaRating}
          humanRating={humanRating}
          cpLoss={currentFlag?.cpLoss ?? null}
        />}
        {activeMode === "spar" && <PositionSpar
          key={`${gameId}:${currentFlag?.ply ?? ply}:spar`}
          fen={fen}
          humanColor={playerColor}
          maiaRating={maiaRating}
          humanRating={humanRating}
          opponentUsername={opponentUsername}
          effectiveRatingFires={effectiveRatingFires}
          resolution={persistSparResolution && currentFlag ? { gameId, ply: currentFlag.ply } : null}
          autoStart
          prewarmMaia={showSparControls}
          prewarmMimic={showSparControls}
          showControls={showSparControls}
          inlineSpar
          onOpenChange={(open) => { if (!open) setActiveMode("review"); }}
          viewLastMove={lastMoveAtPly}
        />}
      </section>

      <div className="min-w-0 space-y-6">
        <Toggle value={activeMode} options={[{ value: "review", label: "Review" }, { value: "compare", label: "Compare moves" }, { value: "spar", label: "Play on" }]} onChange={setActiveMode} ariaLabel="What to do with this position" className="w-full [&>button]:flex-1" />

        {evalPoints.length > 0 && replayMoves.length > 0 && <div className="relative h-16">
          <GameStrip curve={curve} moveCount={replayMoves.length} flags={flags} className="h-full" />
          <span aria-hidden="true" className="absolute bottom-0 top-2 w-0.5 -translate-x-1/2 bg-ink" style={{ left: `${ply / replayMoves.length * 100}%` }} />
          <input type="range" min={0} max={replayMoves.length} value={ply} onChange={(event) => setPly(Number(event.target.value))}
            aria-label="Position in the game" aria-valuetext={`Half-move ${ply} of ${replayMoves.length}${currentCp === null ? "" : `, ${formatPawns(currentCp)}`}`}
            className="scrub absolute inset-0 h-full w-full" />
        </div>}

        {shownFlag ? <section aria-live="polite">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-semibold leading-tight">Move {Math.floor(shownFlag.ply / 2) + 1}, <span className="notation">{shownFlag.san}</span></h2>
            {flagBeforeCp !== null && flagAfterCp !== null && <p className="notation shrink-0 text-base"><span className="sr-only">Evaluation went from </span>{formatPawns(flagBeforeCp)}<span aria-hidden="true" className="mx-1.5 text-ink-3">→</span><span className="sr-only"> to </span><span className={severityText(shownFlag.severity)}>{formatPawns(flagAfterCp)}</span></p>}
          </div>
          <p className="mt-2 text-sm text-ink-2">{shownFlag.explanation}</p>
          {betterMove && <p className="mt-2 text-sm"><span className="notation font-semibold">{betterMove}</span> was better.{shownFlag.findability?.rank ? <span className="text-ink-2"> {shownFlag.findability.rank === 1 ? "Most players at your level find it." : shownFlag.findability.rank <= 3 ? "Players at your level often find it." : "It is hard to find at your level."}</span> : null}</p>}
          {shownFlag.timeSpentSec > 0 && shownFlag.phaseAvgSec > 0 && <LiveGameContext phase={shownFlag.gamePhase} timeSpentSec={shownFlag.timeSpentSec} phaseAvgSec={shownFlag.phaseAvgSec} opponentUsername={opponentUsername} />}
          {shownFlag.patternDescription && <p className="mt-2 text-sm text-ink-2">This matches a mistake you repeat: {shownFlag.patternDescription}.</p>}
          {(shownFlag.evalConfidence === "degraded" || shownFlag.evalConfidence === "degraded_mate_only") && <p className="mt-2 text-xs text-ink-3">Based on a quick, shallower analysis. Treat it as a hint.</p>}
          {activeMode === "review" && showSparControls && <Button type="button" variant="primary" size="md" onClick={() => { setPly(shownFlag.ply); setActiveMode("spar"); }} className="mt-4">Play it again from here</Button>}
        </section> : <p className="text-sm text-ink-3">{activeMode === "spar"
          ? "Pick any move below to start from the position before it."
          : ply === 0 ? "Step through with the arrow keys, or press F for the next flagged move." : "Nothing flagged on this move."}</p>}

        <section>
          <div className="flex min-h-9 items-center justify-between gap-3 border-b border-line pb-1">
            <h2 className="text-sm font-semibold">Moves</h2>
            {flaggedPlies.length > 0 && <div className="flex items-center">
              <StepButton label="Previous flagged move" disabled={!canGoToPreviousFlag} onClick={() => jumpToAdjacentFlag(-1)} path="M12.5 5l-6 5 6 5" />
              <button type="button" onClick={jumpToFirstFlag} className="press min-h-9 rounded-md px-1.5 text-xs text-ink-2 hover:text-ink">{flaggedPlies.length} flagged</button>
              <StepButton label="Next flagged move" disabled={!canGoToNextFlag} onClick={() => jumpToAdjacentFlag(1)} path="M7.5 5l6 5-6 5" />
            </div>}
          </div>
          {replayMoves.length === 0 ? <p className="mt-4 text-sm text-ink-3">No moves were saved for this game.</p> : <ol ref={moveListRef} className="relative max-h-[22rem] overflow-y-auto overscroll-contain py-1 wide:max-h-[max(16rem,calc(100dvh-31rem))]">
            {moveRows.map((row) => <li key={row} className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1 border-b border-line/50 py-px last:border-0">
              <span className="notation pr-1 text-right text-xs text-ink-3">{row + 1}</span>
              {moveButton(row * 2)}
              {moveButton(row * 2 + 1)}
            </li>)}
          </ol>}
        </section>
      </div>
    </div>
  );
}

function StepButton({ label, path, disabled, onClick }: { label: string; path: string; disabled: boolean; onClick: () => void }) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
    className="press grid size-11 place-items-center rounded-md text-ink hover:bg-ink/[0.07] disabled:text-ink-3 disabled:opacity-40 disabled:hover:bg-transparent">
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5"><path d={path} /></svg>
  </button>;
}

/** Stands beside the board. The filled part is your share of the position. */
function EvalBar({ cp }: { cp: number | null }) {
  return <div role="img" aria-label={cp === null ? "No evaluation for this position" : `Evaluation from your side: ${formatPawns(cp)}`} className="relative w-3 shrink-0 overflow-hidden rounded-sm bg-ink/15">
    {cp !== null && <span className="absolute inset-0 origin-bottom bg-baize transition-transform duration-200 ease-out motion-reduce:transition-none" style={{ transform: `scaleY(${evalShare(cp)})` }} />}
    <span className="absolute inset-x-0 top-1/2 h-px bg-paper" />
  </div>;
}

function lastMove(moves: string[], ply: number, initialFen?: string): [Key, Key] | undefined {
  if (ply === 0) return undefined;
  const chess = new Chess(initialFen);
  try {
    for (let index = 0; index < ply; index++) chess.move(moves[index]);
    const history = chess.history({ verbose: true });
    const move = history[history.length - 1];
    return move ? [move.from, move.to] : undefined;
  } catch {
    return undefined;
  }
}

function severityFill(severity: string) {
  return severity === "high" ? "bg-flag" : severity === "medium" ? "bg-warn" : "bg-steel";
}

function severityText(severity: string) {
  return severity === "high" ? "text-flag" : severity === "medium" ? "text-warn" : "text-steel";
}
