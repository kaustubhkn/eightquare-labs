"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Chess } from "chess.js";
import type { Key } from "chessground/types";
import ChessgroundBoard from "@/components/board/ChessgroundBoard";
import { evalFenMultiPv, type MultiPvLine } from "@/lib/eval/stockfishEngine";
import type { DailyPuzzle as DailyPuzzleData } from "@/lib/puzzle/getDailyPuzzle";
import Button from "@/components/ui/Button";

type Status = "idle" | "checking" | "saving" | "correct" | "incorrect" | "error";
const DAILY_PUZZLE_NEAR_EQUAL_CP = 25;

export default function DailyPuzzle({ puzzle }: { puzzle: DailyPuzzleData }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [boardFen, setBoardFen] = useState(puzzle.fenBefore);
  const [solved, setSolved] = useState(false);
  const [busySkipping, setBusySkipping] = useState(false);
  const [acceptNearEqual, setAcceptNearEqual] = useState(false);
  const [prepared, setPrepared] = useState(false);
  const [prepareFailed, setPrepareFailed] = useState(false);
  const [preparedLines, setPreparedLines] = useState<MultiPvLine[] | null>(null);
  const [prepareAttempt, setPrepareAttempt] = useState(0);

  // Start the depth-16 MultiPV search as soon as this puzzle mounts, so a move
  // joins the prepared result instead of starting a search after the click.
  useEffect(() => {
    let active = true;
    void evalFenMultiPv(puzzle.fenBefore, 5).then((lines) => {
      if (active) {
        setPreparedLines(lines);
        setPrepared(true);
      }
    }).catch((error: unknown) => {
      console.error("Daily puzzle engine preparation failed:", error);
      if (active) setPrepareFailed(true);
    });
    return () => { active = false; };
  }, [puzzle.fenBefore, prepareAttempt]);
  const dests = useMemo(() => {
    const chess = new Chess(boardFen);
    const map = new Map<Key, Key[]>();
    for (const move of chess.moves({ verbose: true })) {
      const from = move.from as Key;
      map.set(from, [...(map.get(from) ?? []), move.to as Key]);
    }
    return map;
  }, [boardFen]);

  async function onUserMove(from: Key, to: Key) {
    if (!prepared || status === "checking" || status === "saving" || busySkipping || solved) return;
    const chess = new Chess(puzzle.fenBefore);
    let move;
    try { move = chess.move({ from, to, promotion: "q" }); } catch { return; }
    if (!move) return;
    const playedUci = move.from + move.to + (move.promotion ?? "");
    setBoardFen(chess.fen());
    setStatus("checking");
    try {
      const lines = preparedLines ?? await evalFenMultiPv(puzzle.fenBefore, 5);
      const best = lines.find((line) => line.multipv === 1) ?? lines[0];
      const isTopMove = best?.uci === playedUci;
      const isNearEqual = acceptNearEqual && best?.cp !== null && best?.cp !== undefined && lines.some((line) =>
        line.uci === playedUci && line.cp !== null && line.cp !== undefined &&
        best.cp! - line.cp <= DAILY_PUZZLE_NEAR_EQUAL_CP
      );
      if (!isTopMove && !isNearEqual) {
        setBoardFen(puzzle.fenBefore);
        setStatus("incorrect");
        return;
      }
      setStatus("saving");
      const response = await fetch("/api/puzzle/solve", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: puzzle.gameId, ply: puzzle.ply }),
      });
      if (!response.ok) throw new Error("The correct move could not be saved. Please retry.");
      setSolved(true);
      setStatus("correct");
    } catch (error) {
      setBoardFen(puzzle.fenBefore);
      setStatus("error");
      console.error("Daily puzzle check/save failed:", error);
    }
  }

  async function skip() {
    setBusySkipping(true);
    try {
      const response = await fetch("/api/puzzle/skip", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: puzzle.gameId, ply: puzzle.ply }),
      });
      if (!response.ok) throw new Error("Could not save this skip. Try again.");
      router.refresh();
    } catch (error) {
      setStatus("error");
      console.error("Daily puzzle skip failed:", error);
    } finally {
      setBusySkipping(false);
    }
  }

  const interactive = prepared && !solved && status !== "checking" && status !== "saving" && !busySkipping;
  const busy = status === "checking" || status === "saving";
  const message = prepareFailed ? "The engine could not start."
    : status === "checking" ? "Checking your move…"
    : status === "saving" ? "That's it. Saving…"
    : status === "correct" ? "Solved. This position has left your queue."
    : status === "incorrect" ? (acceptNearEqual ? "Not close enough to the best move. Try another." : "Not the best move. Try another.")
    : status === "error" ? "That did not go through. Try again."
    : !prepared ? "Setting up the engine…"
    : `${puzzle.playerColor === "white" ? "White" : "Black"} to move`;

  return <div className="grid items-center gap-x-12 gap-y-6 wide:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] short:gap-x-6">
    <div className="board-fit overflow-hidden rounded-lg">
      <ChessgroundBoard fen={boardFen} orientation={puzzle.playerColor} interactive={interactive} turnColor={puzzle.playerColor} dests={dests} onUserMove={(from, to) => void onUserMove(from, to)} />
    </div>
    <div>
      <p role="status" aria-live="polite" className={`text-2xl font-semibold leading-tight ${status === "correct" ? "text-baize" : ""}`}>{message}</p>
      <p className="mt-2 max-w-md text-sm text-ink-2">From your game against {puzzle.opponentUsername}. You missed something here.</p>
      <label className="mt-6 flex max-w-md items-start gap-3 text-sm text-ink-2">
        <input type="checkbox" className="mt-0.5" checked={acceptNearEqual} onChange={(event) => setAcceptNearEqual(event.target.checked)} disabled={solved || busy} />
        Accept any move within a quarter of a pawn of the best one
      </label>
      <div className="mt-6 flex flex-wrap gap-2">
        {prepareFailed && <Button type="button" variant="primary" size="md" onClick={() => { setPrepareFailed(false); setPrepareAttempt((attempt) => attempt + 1); }}>Start the engine again</Button>}
        {solved
          ? <Button type="button" variant="primary" size="md" onClick={() => router.refresh()}>Next puzzle</Button>
          : <Button type="button" size="md" onClick={() => void skip()} disabled={busySkipping || busy}>{busySkipping ? "Skipping…" : "Skip this one"}</Button>}
      </div>
    </div>
  </div>;
}
