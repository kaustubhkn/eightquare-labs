"use client";

import { useEffect, useMemo, useState } from "react";
import { analyzePgn, loadPgnSession } from "@/lib/profile-cache";
import type { PgnSessionResult } from "@/lib/profile-cache-types";
import type { FlaggedMove } from "@/types";
import GameReplay from "./GameReplay";
import Button from "@/components/ui/Button";
import Toggle from "@/components/ui/Toggle";
import PageHeader from "@/components/ui/PageHeader";

function headerName(headers: Record<string, string>, key: string): string | null {
  const value = headers[key]?.trim();
  return value && value !== "?" ? value : null;
}

function headerRating(headers: Record<string, string>, eloKeys: string[]): number | null {
  for (const key of eloKeys) {
    const raw = headers[key];
    if (raw === undefined) continue;
    const rating = Number.parseInt(raw, 10);
    if (Number.isFinite(rating) && rating > 0) return rating;
  }
  return null;
}

function toReplayFlag(flag: FlaggedMove) {
  return {
    ply: flag.ply,
    san: flag.san,
    severity: flag.severity,
    flagType: flag.flagType,
    cpLoss: flag.cpLoss,
    mateBefore: flag.mateBefore,
    mateAfter: flag.mateAfter,
    evalConfidence: flag.evalConfidence,
    explanation: flag.explanation,
    timeSpentSec: flag.timeSpentSec,
    phaseAvgSec: flag.phaseAvgSec,
    timeRatio: flag.timeRatio,
    gamePhase: flag.gamePhase,
    patternDescription: null,
    findability: flag.findability ?? null,
  };
}

export default function PgnAnalyzer() {
  const [pgnText, setPgnText] = useState("");
  const [playerColor, setPlayerColor] = useState<"white" | "black">("white");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<PgnSessionResult | null>(null);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    // Deferred so the restore doesn't setState synchronously inside the effect.
    const timer = setTimeout(() => {
      try {
        const saved = loadPgnSession();
        if (saved) {
          setSession(saved);
          setPlayerColor(saved.playerColor);
        }
      } catch {
        // A malformed session blob is simply ignored.
      }
      setRestored(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const playerFlags = useMemo(
    () => session ? session.flaggedMoments.filter((flag) => flag.color === session.playerColor).map(toReplayFlag) : [],
    [session],
  );

  const opponentName = useMemo(() => {
    if (!session) return "PGN opponent";
    const name = headerName(session.headers, session.playerColor === "white" ? "Black" : "White");
    return name ?? "PGN opponent";
  }, [session]);

  const ratings = useMemo(() => {
    if (!session) return { player: null, opponent: null };
    const white = headerRating(session.headers, ["WhiteElo", "WhiteRating", "WhiteFide"]);
    const black = headerRating(session.headers, ["BlackElo", "BlackRating", "BlackFide"]);
    return session.playerColor === "white"
      ? { player: white, opponent: black }
      : { player: black, opponent: white };
  }, [session]);

  async function handleAnalyze() {
    setBusy(true);
    setError(null);
    try {
      setSession(await analyzePgn(pgnText, playerColor));
      setPgnText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setSession(null);
    setError(null);
  }

  if (!restored) return null;

  if (session) return <div className="space-y-8">
    <PageHeader title={`Against ${opponentName}`}
      description={`You had ${session.playerColor}. This game is only in this browser.`}
      aside={<div className="flex flex-wrap gap-2">
        <Button size="md" onClick={reset}>Another game</Button>
        <Button href="/login" size="md" variant="primary">Sign in to save games</Button>
      </div>} />
    <GameReplay key={session.id} gameId={session.id} moves={session.moves} pgn={session.pgn} flags={playerFlags}
      evalPoints={session.gameEval.points} playerColor={session.playerColor} maiaRating={ratings.opponent} humanRating={ratings.player}
      opponentUsername={opponentName} effectiveRatingFires={false} persistSparResolution={false} />
  </div>;

  return <div className="max-w-2xl">
    <PageHeader title="Review one game" description="Paste a PGN from any site. The analysis runs in your browser, and the game stays on this device." />
    <div className="mt-8 space-y-5">
      <Toggle ariaLabel="You played" value={playerColor} onChange={setPlayerColor} options={[{ value: "white", label: "I had white" }, { value: "black", label: "I had black" }]} />
      <label className="block text-sm font-medium">PGN<textarea className="field notation mt-1.5 min-h-56 resize-y py-2.5 font-normal" rows={10} value={pgnText} onChange={(event) => setPgnText(event.target.value)} spellCheck={false} /></label>
      <Button variant="primary" size="md" onClick={() => void handleAnalyze()} disabled={busy || !pgnText.trim()}>{busy ? "Analysing every move…" : "Review this game"}</Button>
      {busy && <p role="status" className="text-sm text-ink-2">This can take a minute. Keep the page open.</p>}
      {error && <p role="alert" className="text-sm text-warn">{error}</p>}
    </div>
  </div>;
}
