"use client";

import { startTransition, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Chess } from "chess.js";
import type { Key } from "chessground/types";
import ChessgroundBoard from "./ChessgroundBoard";
import PositionSpar from "./PositionSpar";
import UsernameForm from "./UsernameForm";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";
import ThemeToggle from "@/components/ui/ThemeToggle";
import Wordmark from "@/components/ui/Wordmark";
import VerdictCard from "./VerdictCard";
import { dismissalId, isDismissed, loadDismissed, saveDismissed } from "@/lib/dismissals";
import { isMaiaWorkerStopped } from "@/lib/maia/useMaiaWorker";
import { useMaia } from "@/lib/ui/useMaia";
import { openingTreeMove } from "@/lib/profile/openingTree";
import { selectTopLegalMaiaMove } from "@/lib/maia/selectLegalMove";
import { useOpponentFeatures } from "@/lib/useOpponentFeatures";
import { extractAllMoveFeatures, buildPlayerProfile } from "@/lib/features/extractFeatures";
import { flagMoves } from "@/lib/flags/flagEngine";
import { computePivotMove } from "@/lib/flags/pivotMove";
import { runBackgroundEval } from "@/lib/onboarding/backgroundEval";
import { getCachedEval, inspectGameEval } from "@/lib/eval/evalCache";
import { emptyProfile, getProfile } from "@/lib/profile/profileCache";
import { loadOpponentMimicProfiles } from "@/lib/profile/opponentMimicProfiles";
import { emptyPieceActivityProfile, updatePieceActivityProfile } from "@/lib/profile/pieceActivityProfile";
import { getPieceActivityProfile, savePieceActivityProfile } from "@/lib/profile/pieceActivityProfileCache";
import type { PieceActivityProfile, OpeningTree } from "@/types";
 

import { appendAttempt, loadAttempts } from "@/lib/attemptLog";
import AttemptSummary from "./AttemptSummary";
import { clearLastUsername, loadLastUsername, saveLastUsername } from "@/lib/lastUsername";
import {
  loadCachedGameData,
  saveCachedGameData,
  isStale,
  type GameData as CachedGameDataShape,
} from "@/lib/gameDataCache";

 
import type { ParsedGame, FlaggedMove, PivotMoveAttribution, PlayerProfile, GameEval } from "@/types";

 

type GameData = CachedGameDataShape;
type EvalPushPayload = {
  gameId: string;
  gameEval: GameEval;
  moveFeatures: ReturnType<typeof extractAllMoveFeatures>;
  flags: FlaggedMove[];
};
type IncomingGameData = Pick<GameData, "games"> &
  Partial<Pick<GameData, "flagged" | "warnings" | "evaluatedGameIds">>;

function isGameData(value: unknown): value is IncomingGameData {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<IncomingGameData>;
  return (
    Array.isArray(candidate.games) &&
    candidate.games.every(
      (game) =>
        !!game &&
        typeof game.id === "string" &&
        Array.isArray(game.moves) &&
        (game.playerColor === "white" || game.playerColor === "black")
    ) &&
    (candidate.flagged === undefined || Array.isArray(candidate.flagged)) &&
    (candidate.warnings === undefined ||
      (Array.isArray(candidate.warnings) &&
        candidate.warnings.every((warning) => typeof warning === "string"))) &&
    (candidate.evaluatedGameIds === undefined || Array.isArray(candidate.evaluatedGameIds))
  );
}

function normalizeGameData(value: IncomingGameData): GameData {
  return {
    ...value,
    flagged: value.flagged ?? [],
    warnings: value.warnings ?? [],
    evaluatedGameIds: value.evaluatedGameIds ?? [],
  };
}

const SEVERITY_ORDER: Record<FlaggedMove["severity"], number> = { high: 0, medium: 1, low: 2 };

// how long Maia "thinks" before playing its move — matches the plan's 1-3s human-like delay
const MAIA_DELAY_MIN_MS = 1000;
const MAIA_DELAY_MAX_MS = 3000;
const MAIA_INFER_TIMEOUT_MS = 60_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Maia inference timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

function maiaRatingsFor(g: ParsedGame): { selfRating: number | null; oppRating: number | null } {
  return { selfRating: g.opponentRating, oppRating: g.playerRating };
}

function sameUser(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
}

function tryPlayUci(chess: Chess, uci: string): boolean {
  try {
    return !!chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci.slice(4) : undefined,
    });
  } catch {
    return false;
  }
}

export default function GamePanel({
  authenticatedUsername = null,
  authenticatedUserId = null,
}: {
  authenticatedUsername?: string | null;
  authenticatedUserId?: string | null;
}) {
  const [username, setUsername] = useState<string | null>(null);
  const [provider, setProvider] = useState<"lichess" | "chesscom">("lichess");
  const [chessUsername, setChessUsername] = useState("");
  const [providers, setProviders] = useState<"lichess" | "chesscom" | "both">("lichess");
  const [data, setData] = useState<GameData | null>(null);
  const [gameIdx, setGameIdx] = useState(0);
  const [ply, setPly] = useState(0);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [flagAnalysisStatus, setFlagAnalysisStatus] = useState<string | null>(null);
  const [analysedHere, setAnalysedHere] = useState<ReadonlySet<string>>(new Set());
  const [flagAnalysisError, setFlagAnalysisError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());


  const [dataFetchedAt, setDataFetchedAt] = useState<number | null>(null);
  const [attemptCount, setAttemptCount] = useState(0);
  const [initialUsernameChecked, setInitialUsernameChecked] = useState(false);
  const fetchRequestIdRef = useRef(0);



  // --- Step 10: replay state ---
  const [replay, setReplay] = useState(false);
  const [turnMode, setTurnMode] = useState<"base" | "mimic" | null>(null);
  const [replayStatus, setReplayStatus] = useState<
    "idle" | "your-turn" | "maia-thinking" | "maia-error" | "game-over"
  >("idle");
  const [replayResult, setReplayResult] = useState<string | null>(null); // e.g. "Checkmate — you win"
  const chessRef = useRef<Chess | null>(null); // the live, mutable replay game — separate from the read-only `fen` memo below
  const [replayFen, setReplayFen] = useState<string | undefined>();
  const [lastMove, setLastMove] = useState<[Key, Key] | undefined>();

   
  const [activeFlag, setActiveFlag] = useState<FlaggedMove | null>(null);
  const [opponentOpeningTree, setOpponentOpeningTree] = useState<OpeningTree | null>(null);
  const [effectiveRatingFiresByOpponent, setEffectiveRatingFiresByOpponent] = useState<Record<string, boolean>>({});
  const [replayFirstMoveSan, setReplayFirstMoveSan] = useState<string | null>(null);
  const [replayFirstMoveTimeSec, setReplayFirstMoveTimeSec] = useState<number | null>(null);
  const replaySessionRef = useRef(0);
  const maiaTurnSessionRef = useRef<number | null>(null);
  const attemptRef = useRef<{ flag: FlaggedMove | null; firstSan: string | null; firstTimeSec: number | null }>({
    flag: null,
    firstSan: null,
    firstTimeSec: null,
  });
  const replayStartedAtRef = useRef<number | null>(null); // wall-clock ms when the board became interactive
  const attemptLoggedRef = useRef(false); // guards against double-logging if checkGameOver fires more than once
  const pivotMoveCache = useRef(new Map<string, PivotMoveAttribution | null>());
  const pivotMoveLoads = useRef(new Map<string, Promise<void>>());
  // Step 3: same cache backs both the replay inline display (activeFlag.pivotMove)
  // and VerdictCard's on-demand pivot section (pivotByKey, looked up by any
  // flag, list or active). One in-flight fetch per key either way.
  const [pivotByKey, setPivotByKey] = useState<Record<string, PivotMoveAttribution | null>>({});
  const [pivotStatusByKey, setPivotStatusByKey] = useState<Record<string, "loading" | "unavailable">>({});
  const pivotKey = (flag: Pick<FlaggedMove, "gameId" | "ply">) => `${flag.gameId}:${flag.ply}`;

  function mergePivotIntoActiveFlag(flag: FlaggedMove, pivotMove: PivotMoveAttribution) {
    setActiveFlag((prev) => prev && prev.gameId === flag.gameId && prev.ply === flag.ply
      ? { ...prev, pivotMove }
      : prev);
  }

  function loadPivotMove(flag: FlaggedMove, g: ParsedGame) {
    const key = pivotKey(flag);
    if (pivotMoveCache.current.has(key)) {
      const cached = pivotMoveCache.current.get(key) ?? null;
      setPivotByKey((prev) => key in prev ? prev : { ...prev, [key]: cached });
      setPivotStatusByKey((prev) => ({ ...prev, [key]: "unavailable" }));
      if (cached) {
        setPivotStatusByKey((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
      if (cached) mergePivotIntoActiveFlag(flag, cached);
      return;
    }
    if (pivotMoveLoads.current.has(key)) return;
    if (flag.ply < 1) {
      pivotMoveCache.current.set(key, null);
      setPivotByKey((prev) => ({ ...prev, [key]: null }));
      setPivotStatusByKey((prev) => ({ ...prev, [key]: "unavailable" }));
      return;
    }
    const pivotPly = flag.ply - 1;
    const positionBeforePivot = new Chess();
    for (let i = 0; i < pivotPly; i++) {
      const san = g.moves[i];
      if (!san) break;
      positionBeforePivot.move(san);
    }
    const pivotSan = g.moves[pivotPly];
    if (!pivotSan) {
      pivotMoveCache.current.set(key, null);
      setPivotByKey((prev) => ({ ...prev, [key]: null }));
      setPivotStatusByKey((prev) => ({ ...prev, [key]: "unavailable" }));
      return;
    }
    setPivotStatusByKey((prev) => ({ ...prev, [key]: "loading" }));
    const load = computePivotMove(positionBeforePivot, pivotPly, pivotSan)
      .then((result) => {
        pivotMoveCache.current.set(key, result);
        setPivotByKey((prev) => ({ ...prev, [key]: result }));
        setPivotStatusByKey((prev) => {
          if (result) {
            const next = { ...prev };
            delete next[key];
            return next;
          }
          return { ...prev, [key]: "unavailable" };
        });
        if (result) mergePivotIntoActiveFlag(flag, result);
      })
      .catch((err) => {
        console.error("Pivot-move attribution failed:", err);
        pivotMoveCache.current.set(key, null);
        setPivotByKey((prev) => ({ ...prev, [key]: null }));
        setPivotStatusByKey((prev) => ({ ...prev, [key]: "unavailable" }));
      })
      .finally(() => {
        pivotMoveLoads.current.delete(key);
      });
    pivotMoveLoads.current.set(key, load);
  }

  // Step 3: VerdictCard-driven loader for the flagged-moves list. Distinct
  // entry point from replayFromFlag's loadPivotMove call — this one resolves
  // the ParsedGame from `data` (replay already has `g` in hand), and is only
  // invoked when a card is expanded, not for every visible flag up front:
  // computePivotMove runs a real multiPV Stockfish search per call, and the
  // list can hold many flags, so eager-loading all of them was rejected as
  // needlessly expensive for a feature that's opt-in per card.
  function loadPivotForListFlag(flag: FlaggedMove) {
    const key = pivotKey(flag);
    if (key in pivotByKey || pivotMoveLoads.current.has(key)) return;
    const g = data?.games.find((game) => game.id === flag.gameId);
    if (!g) return;
    loadPivotMove(flag, g);
  }






  const { infer } = useMaia();

  // --- Step 12: auto-load last-used username on mount, skipping the intake form ---
  useEffect(() => {
    let active = true;
    void (async () => {
      if (authenticatedUserId) {
        try {
          const response = await fetch("/api/account/preferences", { cache: "no-store" });
          if (response.ok) {
            const prefs = await response.json() as { username: string; chessComUsername: string | null; historyProviders: "lichess" | "chesscom" | "both" };
            if (!active) return;
            setChessUsername(prefs.chessComUsername ?? ""); setProviders(prefs.historyProviders);
            setProvider(prefs.historyProviders === "chesscom" ? "chesscom" : "lichess");
            const initial = prefs.historyProviders === "chesscom" ? prefs.chessComUsername : prefs.username;
            startTransition(() => { if (initial) setUsername(initial); setInitialUsernameChecked(true); });
            return;
          }
        } catch { /* show username form if preferences are unavailable */ }
      }
      const last = authenticatedUsername ?? loadLastUsername();
      startTransition(() => { if (last) setUsername(last); setInitialUsernameChecked(true); });
    })();
    return () => { active = false; };
  }, [authenticatedUsername, authenticatedUserId]);

  useEffect(() => {
    if (!username) return;
    
    startTransition(() => {
      setDismissed(loadDismissed(username));
      setAttemptCount(loadAttempts(username).length);
    });
    saveLastUsername(username);

    const cacheProvider = `${providers}:${chessUsername}`;
    const cached = loadCachedGameData(username, cacheProvider);
    if (cached && isGameData(cached) && Number.isFinite(cached.fetchedAt)) {
      const normalizedCache = normalizeGameData(cached);
      // Serve the cache immediately, no network call, no loading spinner —
      // this is the actual "skip the intake" behavior. isStale() just
      // controls whether we show a nudge to refresh, not whether we show
      // anything at all.
      startTransition(() => {
        setData(normalizedCache);
        setDataFetchedAt(cached.fetchedAt);
        setGameIdx(0);
        setPly(0);
        setLoadError(null);
        setLoading(false);
      });
      if (isStale(cached)) fetchLive(username, false);
      return;
    }

    // No cache (first-ever visit for this username, or it was cleared) — fall
    // back to the original live-fetch path from Step 5.
    fetchLive(username);

  }, [username, provider, providers, chessUsername]);

  function fetchLive(forUsername: string, showLoading = true) {
    const requestId = ++fetchRequestIdRef.current;
    setLoadError(null);
    setLoading(showLoading);
    setRefreshing(!showLoading);

    void (async () => {
      try {
        const response = await fetch(
          `/api/games?username=${encodeURIComponent(providers === "chesscom" ? "" : forUsername)}&provider=${provider}&chessUsername=${encodeURIComponent(chessUsername || (providers === "chesscom" ? forUsername : ""))}&providers=${providers}`
        );
        const payload: unknown = await response.json();
        if (!response.ok) {
          const message =
            payload && typeof payload === "object" && "error" in payload
              ? String(payload.error)
              : `Request failed (${response.status})`;
          throw new Error(message);
        }
        if (!isGameData(payload)) {
          throw new Error("The games API returned an invalid response.");
        }
        if (requestId !== fetchRequestIdRef.current) return;

        const normalizedData = normalizeGameData(payload);
        setData(normalizedData);
        saveCachedGameData(forUsername, normalizedData, `${providers}:${chessUsername}`);
        const fetchedAt = Date.now();
        setDataFetchedAt(fetchedAt);
        setGameIdx(0);
        setPly(0);
      } catch (err) {
        if (requestId !== fetchRequestIdRef.current) return;
        const message = err instanceof Error ? err.message : String(err);
        setLoadError(message);
        console.error("Failed to fetch games:", err);
      } finally {
        if (requestId === fetchRequestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    })();
  }

  function refreshData() {
    if (!username) return;
    fetchLive(username, false);
  }

  function switchAccount() {
    fetchRequestIdRef.current++;
    clearLastUsername();
    setUsername(null);
    setData(null);
    setDataFetchedAt(null);
    setAttemptCount(0);
    setDismissed(new Set());
    setGameIdx(0);
    setPly(0);
    setLoading(false);
    setRefreshing(false);
    setLoadError(null);
    exitReplay();
  }


  const game = data?.games[gameIdx];

  const fen = useMemo(() => {
    if (!game) return undefined;
    const chess = new Chess();
    for (let i = 0; i < ply; i++) {
      const san = game.moves[i];
      if (!san) break;
      chess.move(san);
    }
    return chess.fen();
  }, [game, ply]);

  const flagsForGame = useMemo(
    () => data?.flagged.filter((f) => f.gameId === game?.id) ?? [],
    [data, game]
  );

  const visibleFlags = useMemo(() => {
    if (!data) return [];
    return [...data.flagged]
      .filter((f) => !isDismissed(dismissed, f.gameId, f.ply, f.flagType))
      .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  }, [data, dismissed]);

  // Load matchup eligibility signals and the opponent opening tree. Later positions use Base Maia.
  const { features: opponentFeatures, load: loadOpponentFeatures } = useOpponentFeatures(authenticatedUserId);
  useEffect(() => {
    const opponentName = game?.opponentUsername;
    if (!authenticatedUserId || !opponentName || opponentName.toLowerCase() === "anonymous") return;
    let cancelled = false;
    void fetch(`/api/opponent/effective-rating?username=${encodeURIComponent(opponentName)}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Effective rating lookup failed (${response.status})`);
        return response.json() as Promise<{ fires?: boolean }>;
      })
      .then((signal) => {
        if (!cancelled) setEffectiveRatingFiresByOpponent((current) => ({
          ...current, [opponentName.trim().toLowerCase()]: signal.fires === true,
        }));
      })
      .catch((error: unknown) => {
        if (!cancelled) console.info("Effective opponent rating unavailable; mimic stays data-gated:", error);
      });
    return () => { cancelled = true; };
  }, [authenticatedUserId, game?.opponentUsername]);

  useEffect(() => {
    const opponentName = game?.opponentUsername;
    if (!opponentName || opponentName.toLowerCase() === "anonymous") return;
    let cancelled = false;

    startTransition(() => {
      setOpponentOpeningTree(null);
    });

    // Keep the history request sequential with opponent-feature loading.
    void (async () => {
      await loadOpponentFeatures(opponentName);
      if (cancelled) return;

      const profiles = await loadOpponentMimicProfiles(opponentName);
      if (cancelled) return;
      setOpponentOpeningTree(profiles.openingTree);
      if (profiles.openingTree) console.info("Opponent opening tree updated", {
        opponent: opponentName,
        gamesEvaluated: profiles.openingTree.gamesEvaluated,
        positionsSeen: Object.keys(profiles.openingTree.positions).length,
      });
    })().catch((err) => {
      console.error("Opponent feature load failed:", err);
    });

    return () => {
      cancelled = true;
    };
  }, [game?.opponentUsername, loadOpponentFeatures]);

  const persistedFlagsRef = useRef<FlaggedMove[]>([]);
  useEffect(() => {
    persistedFlagsRef.current = data?.flagged ?? [];
  }, [data?.flagged]);

  useEffect(() => {
    if (!username || !data?.games.length) return;

    const games = data.games;
    let cancelled = false;

    // Step 5 (client integration): don't re-run the Stockfish/Maia pipeline
    // or re-push an eval for a game the server already has a persisted
    // GameEval for — /api/games overlays `evaluatedGameIds` and `flagged`
    // for exactly this reason. Only games missing a persisted eval (newly
    // synced, or evaluated before Step 3 wired up the push) go through the
    // engine here; the rest reuse the flags that came back with the fetch.
    const persistedEvaluatedIds = new Set(data.evaluatedGameIds ?? []);
    const reusedFlags = persistedFlagsRef.current.filter((f) => persistedEvaluatedIds.has(f.gameId));
    const gamesToEvaluate = games.filter((g) => !persistedEvaluatedIds.has(g.id));

    if (gamesToEvaluate.length === 0) {
      startTransition(() => {
        setFlagAnalysisError(null);
        setFlagAnalysisStatus(null);
      });
      return () => {
        cancelled = true;
      };
    }

    const allGamesMoveFeatures = extractAllMoveFeatures(games);
    const allMoveFeatures = allGamesMoveFeatures.filter((feature) => !persistedEvaluatedIds.has(feature.gameId));
    const playerProfile = buildPlayerProfile(username, games, allGamesMoveFeatures);
    startTransition(() => {
      setFlagAnalysisError(null);
      setFlagAnalysisStatus("Preparing game evaluations…");
    });

    // Show each game's mistakes as soon as it is done. The full pass below
    // replaces these with the same flags once every game has been read.
    let shown = 0;
    const showFinished = async (done: number) => {
      const finished = gamesToEvaluate.slice(shown, done);
      if (finished.length === 0) return;
      shown = done;
      const flags: FlaggedMove[] = [];
      for (const finishedGame of finished) {
        const gameEval = await getCachedEval(finishedGame.id, finishedGame.moves.length);
        if (gameEval) flags.push(...flagMoves(
          allMoveFeatures.filter((feature) => feature.gameId === finishedGame.id),
          playerProfile, emptyProfile(username), gameEval, finishedGame.playerColor, finishedGame.result,
        ));
      }
      if (cancelled) return;
      const ids = new Set(finished.map((finishedGame) => finishedGame.id));
      setAnalysedHere((current) => new Set([...current, ...ids]));
      if (flags.length > 0) setData((current) => !current || current.games !== games ? current : {
        ...current,
        flagged: [...current.flagged.filter((flag) => !ids.has(flag.gameId)), ...flags].sort((a, b) => (b.cpLoss ?? -1) - (a.cpLoss ?? -1)),
      });
    };

    void (async () => {
      try {
        await runBackgroundEval(username, gamesToEvaluate, (progress) => {
          if (cancelled || progress.total === 0) return;
          void showFinished(progress.done).catch((error) => console.error("Could not show a finished game:", error));
          setFlagAnalysisStatus(
            `Evaluating game ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`
          );
        });
        if (cancelled) return;

        setFlagAnalysisStatus("Generating flags…");
        const weaknessProfile = (await getProfile(username)) ?? emptyProfile(username);
        const pieceActivityProfile =
          (await getPieceActivityProfile(username)) ?? emptyPieceActivityProfile(username);
        const flagged: FlaggedMove[] = [...reusedFlags];
        const evalPushes: EvalPushPayload[] = [];
        const evalQualityIssues: ReturnType<typeof inspectGameEval>[] = [];
        let expectedPlies = 0;
        let cpComparablePlies = 0;
        let mateOnlyPlies = 0;
        let unscoredPlies = 0;
        const moveFeatureCoverageIssues: { gameId: string; parsedMoves: number; features: number }[] = [];

        for (const evaluatedGame of gamesToEvaluate) {
          const gameEval = await getCachedEval(evaluatedGame.id, evaluatedGame.moves.length);
          if (!gameEval) {
            evalQualityIssues.push({
              gameId: evaluatedGame.id,
              expectedPlyCount: evaluatedGame.moves.length,
              actualPointCount: 0,
              missingPlies: Array.from({ length: evaluatedGame.moves.length }, (_, ply) => ply),
              duplicatePlies: [], invalidPlies: [], extraPlies: [], invalidScorePlies: [],
              invalidDepthPlies: [], mateOnlyPlies: [], cpComparablePlies: [],
              structurallyComplete: false,
            });
            expectedPlies += evaluatedGame.moves.length;
            unscoredPlies += evaluatedGame.moves.length;
            continue;
          }
          const quality = inspectGameEval(gameEval, evaluatedGame.moves.length);
          expectedPlies += quality.expectedPlyCount;
          cpComparablePlies += quality.cpComparablePlies.length;
          mateOnlyPlies += quality.mateOnlyPlies.length;
          unscoredPlies += quality.invalidScorePlies.length;
          if (
            !quality.structurallyComplete || quality.invalidScorePlies.length > 0 ||
            quality.invalidDepthPlies.length > 0 || quality.mateOnlyPlies.length > 0
          ) {
            evalQualityIssues.push(quality);
          }
          const gameFeatures = allMoveFeatures.filter((feature) => feature.gameId === evaluatedGame.id);
          if (gameFeatures.length !== evaluatedGame.moves.length) {
            moveFeatureCoverageIssues.push({
              gameId: evaluatedGame.id,
              parsedMoves: evaluatedGame.moves.length,
              features: gameFeatures.length,
            });
          }
          const gameFlags = flagMoves(
            gameFeatures,
            playerProfile,
            weaknessProfile,
            gameEval,
            evaluatedGame.playerColor,
            evaluatedGame.result
          );
          flagged.push(...gameFlags);
          if (sameUser(username, authenticatedUsername)) {
            evalPushes.push({
              gameId: evaluatedGame.id,
              gameEval,
              moveFeatures: gameFeatures,
              flags: gameFlags,
            });
          }
          updatePieceActivityProfile(
            pieceActivityProfile,
            evaluatedGame.id,
            evaluatedGame.moves,
            gameEval,
            gameFeatures,
            evaluatedGame.playerColor
          );
        }

        await savePieceActivityProfile(pieceActivityProfile);
        console.info("Piece-activity profile updated", {
          username,
          gamesEvaluated: pieceActivityProfile.gamesEvaluated,
          confidence: pieceActivityProfile.confidence,
        });

        console.info("Flagging evaluation coverage", {
          username,
          games: games.length,
          expectedPlies,
          cpComparablePlies,
          cpComparableRate: expectedPlies > 0 ? Number((cpComparablePlies / expectedPlies).toFixed(4)) : 0,
          mateOnlyPlies,
          unscoredPlies,
          moveFeatureCoverageIssues: moveFeatureCoverageIssues.length,
          flaggedMoves: flagged.length,
        });
        if (evalQualityIssues.length > 0) {
          console.warn("Flagging skipped or encountered incomplete evaluation data", evalQualityIssues);
        }
        if (moveFeatureCoverageIssues.length > 0) {
          console.warn("Parsed moves missing extracted move features", moveFeatureCoverageIssues);
        }

        if (cancelled) return;
        flagged.sort((a, b) => (b.cpLoss ?? -1) - (a.cpLoss ?? -1));
        setData((current) => {
          if (!current || current.games !== games) return current;
          const updated = { ...current, flagged };
          saveCachedGameData(username, updated, `${providers}:${chessUsername}`);
          return updated;
        });
        if (evalPushes.length > 0) {
          setFlagAnalysisStatus("Saving evaluation results to your account…");
          void pushCompletedEvaluations(playerProfile, evalPushes).then(({ saved, failed }) => {
            if (!cancelled) {
              setFlagAnalysisStatus(
                failed > 0
                  ? `Saved ${saved}/${evalPushes.length} games. ${failed} did not save and will retry next time.`
                  : null
              );
            }
          });
        } else {
          setFlagAnalysisStatus(null);
        }
      } catch (error) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : String(error);
        setFlagAnalysisError(message);
        setFlagAnalysisStatus(null);
        console.error("Flag analysis failed:", error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [username, data?.games, data?.evaluatedGameIds, authenticatedUsername]);

  async function pushCompletedEvaluations(profile: PlayerProfile, entries: EvalPushPayload[]) {
    let saved = 0;
    let failed = 0;

    // Keep pushes sequential: the endpoint incrementally folds each game
    // into the user's weakness profile, so concurrent requests could race
    // while reading and writing that aggregate row.
    for (let entryIndex = 0; entryIndex < entries.length; entryIndex++) {
      const entry = entries[entryIndex];
      let persisted = false;
      for (let attempt = 0; attempt < 3 && !persisted; attempt++) {
        try {
          const response = await fetch("/api/eval/push", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...entry, playerProfile: profile }),
          });
          if (response.status === 401) {
            console.info("Skipping evaluation persistence: sign in to save results across devices.");
            failed += entries.length - entryIndex;
            return { saved, failed };
          }
          if (!response.ok) {
            const result = (await response.json().catch(() => ({}))) as { error?: string; detail?: string };
            const reason = result.detail ? `${result.error ?? "request failed"}: ${result.detail}` : result.error;
            throw new Error(reason ?? `request failed (${response.status})`);
          }
          saved++;
          persisted = true;
        } catch (error) {
          if (attempt === 2) {
            failed++;
            console.error("Failed to persist evaluated game after retries:", entry.gameId, error);
          } else {
            await new Promise((resolve) => window.setTimeout(resolve, 500 * 2 ** attempt));
          }
        }
      }
    }

    console.info("Client evaluation persistence finished", {
      username: profile.username,
      saved,
      failed,
      total: entries.length,
    });
    return { saved, failed };
  }

  function jumpToFlag(flag: FlaggedMove) {
    if (!data) return;
    const idx = data.games.findIndex((g) => g.id === flag.gameId);
    if (idx === -1) return;
    setGameIdx(idx);
    setPly(flag.ply + 1);
    setReplay(false);
  }

  function dismissFlag(flag: FlaggedMove) {
    if (!username) return;
    const id = dismissalId(flag.gameId, flag.ply, flag.flagType);
    const next = new Set(dismissed);
    next.add(id);
    setDismissed(next);
    saveDismissed(username, next);
  }

  function opponentLabelFor(flag: FlaggedMove): string | undefined {
    const g = data?.games.find((gm) => gm.id === flag.gameId);
    return g ? `vs ${g.opponentUsername}` : undefined;
  }

  // --- Step 10: start replay from a flagged move ---
  function retryReplay() {
     if (activeFlag) replayFromFlag(activeFlag);
  }

  function replayFromFlag(flag: FlaggedMove) {
    if (!data) return;
    const idx = data.games.findIndex((g) => g.id === flag.gameId);
    if (idx === -1) return;
    const g = data.games[idx];

    const chess = new Chess();
    for (let i = 0; i < flag.ply; i++) {
      const san = g.moves[i];
      if (!san) break;
      chess.move(san);
    }
    chessRef.current = chess;

    setGameIdx(idx);
    setReplay(true);
    setReplayResult(null);
    setLastMove(undefined);
    setReplayFen(chess.fen());

    replaySessionRef.current += 1;
    attemptRef.current = { flag, firstSan: null, firstTimeSec: null };
    setActiveFlag(flag);
    setReplayFirstMoveSan(null);
    setReplayFirstMoveTimeSec(null);
    attemptLoggedRef.current = false;
    loadPivotMove(flag, g);

    // flag.ply is 0-indexed; whoever's turn it is at that ply is the user's turn
    // (the flag IS that move — the user gets a fresh shot at the same decision point)
    setReplayStatus("your-turn");
    replayStartedAtRef.current = Date.now();

    // If, after reconstructing the position, it's actually the opponent's turn
    // (shouldn't normally happen since a flagged move is always the user's own move,
    // but guarding anyway) kick off Maia immediately instead of waiting on a user click.
    if (chess.turn() !== (g.playerColor === "white" ? "w" : "b")) {
      runMaiaTurn(chess, g);
    }
  }

  function legalDests(chess: Chess): Map<Key, Key[]> {
    const dests = new Map<Key, Key[]>();
    for (const m of chess.moves({ verbose: true })) {
      const from = m.from as Key;
      const arr = dests.get(from) ?? [];
      arr.push(m.to as Key);
      dests.set(from, arr);
    }
    return dests;
  }


  async function runMaiaTurn(chess: Chess, g: ParsedGame) {
    const session = replaySessionRef.current;
    if (maiaTurnSessionRef.current === session) return;
    maiaTurnSessionRef.current = session;
    const stale = () => replaySessionRef.current !== session;

    try {
      setReplayStatus("maia-thinking");
      setTurnMode(null);

      const { selfRating, oppRating } = maiaRatingsFor(g);
      const inferenceFen = chess.fen();
      const matchingOpeningTree = sameUser(opponentOpeningTree?.username, g.opponentUsername)
        ? opponentOpeningTree
        : null;
      const openingMove = chess.history().length < 12
        ? openingTreeMove(matchingOpeningTree, inferenceFen)
        : null;
      if (openingMove && tryPlayUci(chess, openingMove)) {
        setTurnMode("mimic");
        console.info("Maia replay choice", {
          gameId: g.id,
          usedOpeningTree: true,
          openingMove,
          inferenceSkipped: true,
        });
        setReplayFen(chess.fen());
        setLastMove([openingMove.slice(0, 2) as Key, openingMove.slice(2, 4) as Key]);
        if (!checkGameOver(chess, g)) setReplayStatus("your-turn");
        return;
      }
      const { logitsMaia } = await withTimeout(
        infer(inferenceFen, selfRating, oppRating),
        MAIA_INFER_TIMEOUT_MS
      );
      if (stale()) return;
      const baseMoveUci = await selectTopLegalMaiaMove(inferenceFen, logitsMaia);
      if (stale()) return;
      setTurnMode("base");

      console.info("Maia replay choice", {
        gameId: g.id,
        playerColor: g.playerColor,
        maiaColor: g.playerColor === "white" ? "black" : "white",
        selfRating,
        oppRating,
        usedOpeningTree: false,
        baseTopMove: baseMoveUci,
        rerankerApplied: false,
      });

      const delay = MAIA_DELAY_MIN_MS + Math.random() * (MAIA_DELAY_MAX_MS - MAIA_DELAY_MIN_MS);
      await new Promise((res) => setTimeout(res, delay));
      if (stale()) return;

      const playedUci = baseMoveUci && tryPlayUci(chess, baseMoveUci) ? baseMoveUci : null;

      if (!playedUci) {
        if (!checkGameOver(chess, g)) setReplayStatus("maia-error");
        return;
      }

      setReplayFen(chess.fen());
      setLastMove([playedUci.slice(0, 2) as Key, playedUci.slice(2, 4) as Key]);

      if (!checkGameOver(chess, g)) {
        setReplayStatus("your-turn");
      }
    } catch (err) {
      if (isMaiaWorkerStopped(err)) return;
      console.error("runMaiaTurn failed:", err);
      if (!stale()) setReplayStatus("maia-error");
    } finally {
      if (maiaTurnSessionRef.current === session) maiaTurnSessionRef.current = null;
    }
  }

  function retryMaiaTurn() {
    const chess = chessRef.current;
    if (!chess || !game) return;
    runMaiaTurn(chess, game);
  }


  function checkGameOver(chess: Chess, g: ParsedGame): boolean {
    if (!chess.isGameOver()) return false;
    setReplayStatus("game-over");
    const userIsWhite = g.playerColor === "white";
    const userToMove = chess.turn() === (userIsWhite ? "w" : "b");
    let outcome: string;
    if (chess.isCheckmate()) {
      // side to move is the one who got mated 
      outcome = userToMove ? "Checkmate, you lost" : "Checkmate, you won";
    } else if (chess.isStalemate()) {
      outcome = "Draw by stalemate";
    } else if (chess.isThreefoldRepetition()) {
      outcome = "Draw by repetition";
    } else if (chess.isInsufficientMaterial()) {
      outcome = "Draw, not enough material";
    } else if (chess.isDraw()) {
      outcome = "Draw by the 50-move rule";
    } else {
      outcome = "Game over";
    }
    setReplayResult(outcome);

    const { flag, firstSan, firstTimeSec } = attemptRef.current;
    if (!attemptLoggedRef.current && username && flag) {
       attemptLoggedRef.current = true;
       appendAttempt(username, {
         gameId: flag.gameId,
         ply: flag.ply,
         flagSan: flag.san,
         flagTimeSpentSec: flag.timeSpentSec,
         replaySan: firstSan,
         replayTimeSec: firstTimeSec,
         outcome,
         loggedAt: Date.now(),
       });
       setAttemptCount(loadAttempts(username).length);
     }


    return true;
  }

  function handleUserMove(from: Key, to: Key) {
    const chess = chessRef.current;
    if (!chess || !game || replayStatus !== "your-turn") return;
    let moveResult;
    try {
      moveResult = chess.move({ from, to, promotion: "q" }); // always auto-queen for now — underpromotion UI not in scope
    } catch {
      return;
    }
    if (!moveResult) return; // illegal or malformed, Chessground shouldn't offer it anyway given dests

    if (attemptRef.current.firstSan === null) {
      const startedAt = replayStartedAtRef.current;
      const timeSec = startedAt ? (Date.now() - startedAt) / 1000 : null;
      attemptRef.current = { ...attemptRef.current, firstSan: moveResult.san, firstTimeSec: timeSec };
      setReplayFirstMoveSan(moveResult.san);
      setReplayFirstMoveTimeSec(timeSec);
    }

    setReplayFen(chess.fen());
    setLastMove([from, to]);

    if (!checkGameOver(chess, game)) {
      runMaiaTurn(chess, game);
    }
    
  }
  

  function exitReplay() {
    replaySessionRef.current += 1;
    maiaTurnSessionRef.current = null;
    attemptRef.current = { flag: null, firstSan: null, firstTimeSec: null };
    setReplay(false);
    setReplayStatus("idle");
    setReplayResult(null);
    setReplayFen(undefined);
    setLastMove(undefined);
    chessRef.current = null;
    setActiveFlag(null);
    setReplayFirstMoveSan(null);
    setReplayFirstMoveTimeSec(null);
    replayStartedAtRef.current = null;
  }

  
  if (!initialUsernameChecked) return null; // avoid a flash of the form before we've checked localStorage
  if (!username) return <UsernameForm onSubmit={(name, chessName, sources) => { setProvider(sources === "chesscom" ? "chesscom" : "lichess"); setProviders(sources); setChessUsername(chessName); setUsername(name || chessName); }} />;
  if (loading) {
    return <PanelMessage title="Fetching your games" action={<Button type="button" variant="ghost" onClick={switchAccount}>Use another account</Button>} />;
  }

  if (!data || data.games.length === 0) {
    return <PanelMessage
      title={loadError ? "Your games did not load" : `No recent rapid games for ${username}`}
      detail={loadError ?? "Only rated rapid games are reviewed here."}
      action={<>
        {loadError && <Button type="button" variant="primary" onClick={() => fetchLive(username)}>Try again</Button>}
        <Button type="button" onClick={switchAccount}>Use another account</Button>
      </>} />;
  }

  const userColor = game?.playerColor;
  const liveChess = chessRef.current;
  const isInteractive = replay && replayStatus === "your-turn";

  return (
    <PanelFrame aside={<>
      {dataFetchedAt && <span className="hidden sm:inline">{username}, updated {Math.max(0, Math.round((Date.now() - dataFetchedAt) / 60000))} min ago{isStale({ ...data, fetchedAt: dataFetchedAt }) ? " (old)" : ""}</span>}
      <Button type="button" variant="ghost" onClick={refreshData} disabled={refreshing}>{refreshing ? "Refreshing…" : "Refresh"}</Button>
      <Button type="button" variant="ghost" onClick={switchAccount}>Switch account</Button>
    </>}>
    {(loadError || flagAnalysisStatus || flagAnalysisError || data.warnings.length > 0) && <div role="status" className="mb-5 space-y-1 text-sm">
      {flagAnalysisStatus && <p className="text-ink-2">{flagAnalysisStatus}</p>}
      {loadError && <p className="text-warn">Refresh failed: {loadError}</p>}
      {flagAnalysisError && <p className="text-warn">Analysis stopped: {flagAnalysisError}</p>}
      {data.warnings.map((warning) => <p key={warning} className="text-warn">{warning}</p>)}
    </div>}
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-8 wide:grid-cols-[minmax(0,1fr)_minmax(18rem,25rem)] short:gap-x-6">
      <div className="board-fit min-w-0">
        <label className="mb-3 block">
          <span className="sr-only">Game</span>
          <select className="field truncate"
            value={gameIdx}
            onChange={(e) => {
              setGameIdx(Number(e.target.value));
              setPly(0);
              exitReplay();
            }}
            disabled={replay}
          >
            {data.games.map((g, i) => (
              <option key={g.id} value={i}>
                {g.result === "win" ? "Won against" : g.result === "loss" ? "Lost to" : "Drew with"} {g.opponentUsername}, {g.openingName ?? "unknown opening"}{data.evaluatedGameIds.includes(g.id) || analysedHere.has(g.id) ? "" : flagAnalysisStatus ? " (analysing)" : ""}
              </option>
            ))}
          </select>
        </label>

        {replay && liveChess ? (
          <>
            {activeFlag && <Card className="mb-3 p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-medium text-ink">Why this position</h2>
                <span className="text-xs text-ink-3">Move {activeFlag.moveNumber}, {activeFlag.san}</span>
              </div>
              <p className="mt-2 text-sm leading-5 text-ink-2">{activeFlag.explanation}</p>
              <p className="mt-2 text-xs text-ink-3">{activeFlag.cpLoss === null ? "Forced-mate evaluation" : `Eval loss: ${(activeFlag.cpLoss / 100).toFixed(1)} pawns`}{activeFlag.evalConfidence === "degraded" || activeFlag.evalConfidence === "degraded_mate_only" ? " · lower-depth estimate; review with caution" : ""}{activeFlag.timeSpentSec > 0 ? ` · played in ${activeFlag.timeSpentSec.toFixed(1)}s` : ""}</p>
            </Card>}
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-ink-2" aria-live="polite">
              {turnMode === null ? <span className="text-ink-3">Choosing Maia’s move…</span> : (
                <Pill>
                  {turnMode === "mimic" && game?.opponentUsername
                    ? `Playing like ${game.opponentUsername}`
                    : "Maia"}
                </Pill>
              )}
            </div>
            <div className="overflow-hidden rounded-lg"><ChessgroundBoard
              fen={replayFen ?? liveChess.fen()}
              orientation={userColor}
              interactive={isInteractive}
              turnColor={liveChess.turn() === "w" ? "white" : "black"}
             
              dests={isInteractive ? legalDests(liveChess) : undefined}
              lastMove={lastMove}
              onUserMove={handleUserMove}
            /></div>
            <Card variant="muted" className="mt-3 flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-sm text-ink-2">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${replayStatus === "your-turn" ? "animate-pulse bg-warn" : "bg-ink-3"}`} />
                {replayStatus === "your-turn" && "Your move"}
                {replayStatus === "maia-thinking" && "Maia is thinking…"}
                {replayStatus === "maia-error" && (
                  <>
                  Maia couldn&apos;t produce a move.{" "}
                    <Button type="button" onClick={retryMaiaTurn}>Retry Maia&apos;s move</Button>
                  </>
                )}
                {replayStatus === "game-over" && "Game over"}
              </div>

              {replayStatus !== "game-over" && (
                 <Button type="button" variant="ghost" size="sm" className="text-xs text-ink-3" onClick={exitReplay}>Exit replay</Button>
             )}

            </Card>

            {/* Reserved for Phase 3: pivot-move context (activeFlag.pivotMove),
                shown while replay is in progress, not just at game-over. Null
                until Phase 3's attribution logic exists — render nothing until then. */}
            {activeFlag?.pivotMove && (
              <div className="mt-1 text-xs text-ink-3">
                Pivot: {activeFlag.pivotMove.san} (ply {activeFlag.pivotMove.ply})
              </div>
            )}

            {replayStatus === "game-over" && activeFlag && (
              <AttemptSummary
                flag={activeFlag}
                replaySan={replayFirstMoveSan}
                replayTimeSec={replayFirstMoveTimeSec}
                outcome={replayResult ?? "Game over"}
                onRetry={retryReplay}
                onExit={exitReplay}
              />
            )}
          

          </>
        ) : (
          fen && game && <>
            <div className="space-y-4">
              <PositionSpar
                fen={fen}
                humanColor={game.playerColor}
                maiaRating={game.opponentRating}
                humanRating={game.playerRating}
                opponentUsername={game.opponentUsername}
                opponentFeatures={sameUser(opponentFeatures?.username, game.opponentUsername) ? opponentFeatures : null}
                effectiveRatingFires={effectiveRatingFiresByOpponent[game.opponentUsername.trim().toLowerCase()] ?? false}
                openingTree={sameUser(opponentOpeningTree?.username, game.opponentUsername) ? opponentOpeningTree : null}
                prewarmMimic={false}
                inferOverride={infer}
                boardClassName="w-full overflow-hidden rounded-lg"
              />
            </div>
          </>
        )}
      </div>

      <div className="min-w-0 space-y-8">
        <section>
          <h2 className="border-b border-line pb-2 text-sm font-semibold">Moves</h2>
          <ol className="max-h-72 overflow-y-auto overscroll-contain py-1">
            {Array.from({ length: Math.ceil((game?.moves.length ?? 0) / 2) }, (_, row) => (
              <li key={row} className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1 border-b border-line/50 py-px last:border-0">
                <span className="notation pr-1 text-right text-xs text-ink-3">{row + 1}</span>
                {[row * 2, row * 2 + 1].map((i) => {
                  const san = game?.moves[i];
                  if (!san) return <span key={i} />;
                  const flag = flagsForGame.find((f) => f.ply === i);
                  const active = ply === i + 1;
                  return <button key={i} type="button" onClick={() => { setPly(i + 1); exitReplay(); }} aria-current={active ? "step" : undefined}
                    aria-label={`Review move ${row + 1}${i % 2 === 0 ? "." : "…"} ${san}${flag ? `, ${flag.severity} severity flag` : ""}`}
                    className={`notation flex min-h-8 items-center gap-1.5 rounded px-2 text-left text-sm ${active ? "bg-ink text-paper" : "hover:bg-ink/[0.07]"}`}>
                    {san}
                    {flag && <span aria-hidden="true" className={`h-2.5 w-2 shrink-0 [clip-path:polygon(0_0,100%_35%,20%_70%,20%_100%,0_100%)] ${active ? "bg-current" : flag.severity === "high" ? "bg-flag" : flag.severity === "medium" ? "bg-warn" : "bg-steel"}`} />}
                  </button>;
                })}
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="text-lg font-semibold">{visibleFlags.length === 0 ? (flagAnalysisStatus ? "Looking for mistakes" : "Nothing flagged") : `${visibleFlags.length} flagged ${visibleFlags.length === 1 ? "move" : "moves"} across your games`}</h2>
          {visibleFlags.length === 0 && <p className="mt-1 text-sm text-ink-2">{flagAnalysisStatus ? "They will appear here as each game is analysed." : "No costly moves found, or you have dismissed them all."}</p>}
          <div className="mt-3 space-y-3">
            {visibleFlags.map((flag) => (
              <VerdictCard
                key={dismissalId(flag.gameId, flag.ply, flag.flagType)}
                flag={flag}
                opponentLabel={opponentLabelFor(flag)}
                opponentUsername={data.games.find((g) => g.id === flag.gameId)?.opponentUsername}
                authenticatedUserId={authenticatedUserId}
                onJump={() => jumpToFlag(flag)}
                onDismiss={() => dismissFlag(flag)}
                onReplay={() => replayFromFlag(flag)}
                pivotMove={flag.pivotMove ?? pivotByKey[pivotKey(flag)] ?? null}
                pivotLoading={pivotStatusByKey[pivotKey(flag)] === "loading"}
                onLoadPivot={() => loadPivotForListFlag(flag)}
              />
            ))}
          </div>
          {attemptCount > 0 && <p className="mt-4 text-xs text-ink-3">You have replayed {attemptCount} {attemptCount === 1 ? "position" : "positions"} on this device.</p>}
        </section>
      </div>
    </div>
    </PanelFrame>
  );
}

function PanelFrame({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[77.5rem] px-4 pb-16 sm:px-6 lg:px-10">
    <header className="-mr-3 flex items-center justify-between gap-4 pb-6 pt-3 lg:pt-6">
      <Wordmark />
      <div className="flex min-w-0 items-center gap-1 text-xs text-ink-2">{aside}<ThemeToggle /></div>
    </header>
    <main>{children}</main>
  </div>;
}

function PanelMessage({ title, detail, action }: { title: string; detail?: string; action: ReactNode }) {
  return <PanelFrame>
    <div role="status" className="py-20">
      <h1 className="title">{title}</h1>
      {detail && <p className="mt-2 text-base text-ink-2">{detail}</p>}
      <div className="mt-6 flex flex-wrap gap-2">{action}</div>
    </div>
  </PanelFrame>;
}
