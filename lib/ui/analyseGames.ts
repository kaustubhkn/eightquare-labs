"use client";

import { saveProfileCache } from "@/lib/profile-cache";
import type { DashboardGame, DashboardGamesData } from "@/lib/dashboard/getGamesData";
import type { UserProfileCache } from "@/lib/profile-cache-types";
import type { FlaggedMove, GameEval, MoveFeature, ParsedGame, PlayerProfile, WeaknessProfile } from "@/types";

const PROFILE_SYNC_ENGINE_VERSION = "stockfish-19-lite-single-depth16-target-v3";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function responseError(response: Response, fallback: string): Promise<Error> {
  const payload: unknown = await response.json().catch(() => null);
  const message = isRecord(payload) && typeof payload.error === "string" ? payload.error : fallback;
  return new Error(`${message} (${response.status})`);
}

function toParsedGame(game: DashboardGame): ParsedGame {
  if (!Array.isArray(game.moves)) throw new Error(`Moves were not included for game ${game.lichessGameId}.`);
  if (game.playerColor !== "white" && game.playerColor !== "black") {
    throw new Error(`Game ${game.lichessGameId} has an invalid player color.`);
  }
  return {
    id: game.lichessGameId,
    playerColor: game.playerColor,
    opponentUsername: game.opponentUsername,
    opponentRating: game.opponentRating,
    playerRating: game.playerRating,
    moves: game.moves,
    clocks: game.clocks ?? null,
    clockInitialSec: game.clockInitialSec ?? null,
    clockIncrementSec: game.clockIncrementSec ?? null,
    openingName: game.openingName,
    openingEco: game.openingEco,
    result: game.result === "win" || game.result === "loss" ? game.result : "draw",
    rated: game.rated,
    speed: game.speed,
    createdAt: game.createdAt ? Date.parse(String(game.createdAt)) : null,
  };
}

async function fetchAllSavedGames(): Promise<DashboardGame[]> {
  const firstResponse = await fetch("/api/dashboard/games?page=1&includeMoves=true", { cache: "no-store" });
  if (!firstResponse.ok) throw await responseError(firstResponse, "Could not load saved games for analysis.");
  const firstPage = await firstResponse.json() as DashboardGamesData;
  const games = [...firstPage.games];

  for (let page = 2; page <= firstPage.totalPages; page++) {
    const response = await fetch(`/api/dashboard/games?page=${page}&includeMoves=true`, { cache: "no-store" });
    if (!response.ok) throw await responseError(response, `Could not load saved games page ${page}.`);
    const result = await response.json() as DashboardGamesData;
    games.push(...result.games);
  }
  if (games.length !== firstPage.totalGames) {
    throw new Error(`Expected ${firstPage.totalGames} saved games, but loaded ${games.length}.`);
  }
  return games;
}

async function pushEvaluation(
  gameId: string,
  gameEval: GameEval,
  moveFeatures: MoveFeature[],
  flags: FlaggedMove[],
  playerProfile: PlayerProfile,
): Promise<void> {
  const response = await fetch("/api/eval/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gameId, gameEval, moveFeatures, flags, playerProfile }),
  });
  if (!response.ok) throw await responseError(response, `Could not persist analysis for game ${gameId}.`);
}

export interface AnalysisProgress { done: number; failed: number; total: number; opponentUsername: string | null }

/**
 * Evaluates every saved game that has no analysis yet, in this browser at
 * depth 16, and stores each result as it finishes. The server queue only
 * covers rated wins, so losses and draws depend on this. Safe to stop: work
 * already stored stays, and a half-finished game resumes from its checkpoint.
 */
export async function analyseSavedGames(userId: string, { signal, onProgress }: {
  signal?: AbortSignal;
  onProgress?: (progress: AnalysisProgress) => void;
} = {}): Promise<AnalysisProgress> {
  const account = await signedInAccount();
  if (account.userId !== userId) throw new Error("You are signed in to a different account now. Refresh the page.");

  const { extractAllMoveFeatures, buildPlayerProfile, extractMoveFeatures } =
    await import("@/lib/features/extractFeatures");
  const { evalGame } = await import("@/lib/eval/evalCache");
  const { flagMoves } = await import("@/lib/flags/flagEngine");
  const savedGames = await fetchAllSavedGames();
  const games = savedGames.map(toParsedGame);
  const allFeatures = extractAllMoveFeatures(games);
  const playerProfile = buildPlayerProfile(account.username, games, allFeatures);
  const emptyProfile: PlayerProfile = games.length > 0
    ? playerProfile
    : {
        username: "",
        gamesAnalyzed: 0,
        avgMoveTimeSecByPhase: { opening: null, middlegame: null, endgame: null },
        premoveRate: 0,
        mostCommonOpenings: [],
        avgOpponentRating: null,
      };
  const emptyWeaknessProfile: WeaknessProfile = {
    username: "",
    patterns: [],
    evaluatedGameIds: [],
    gamesEvaluated: 0,
    gamesFetched: games.length,
    confidence: "low",
    builtAt: Date.now(),
  };

  const waiting = savedGames.flatMap((savedGame, index) => savedGame.evaluated || !games[index]?.moves.length ? [] : [games[index]!]);
  const progress: AnalysisProgress = { done: 0, failed: 0, total: waiting.length, opponentUsername: null };
  for (const game of waiting) {
    if (signal?.aborted) break;
    progress.opponentUsername = game.opponentUsername;
    onProgress?.({ ...progress });
    try {
      const gameEval = await evalGame(game.id, game.moves);
      if (gameEval.engineVersion !== PROFILE_SYNC_ENGINE_VERSION || gameEval.points.length !== game.moves.length) {
        throw new Error(`Game ${game.id} did not receive a complete analysis.`);
      }
      const moveFeatures = extractMoveFeatures(game);
      const flags = flagMoves(moveFeatures, emptyProfile, emptyWeaknessProfile, gameEval, game.playerColor, game.result);
      await pushEvaluation(game.id, gameEval, moveFeatures, flags, playerProfile);
      progress.done++;
    } catch (error) {
      // One bad game must not stop the rest.
      console.error("Could not analyse saved game:", game.id, error);
      progress.failed++;
    }
  }
  progress.opponentUsername = null;
  if (progress.done > 0) await refreshProfile(userId);
  onProgress?.({ ...progress });
  return progress;
}

/** Replaces the copy on this device with what is stored in the account. */
export async function refreshProfile(userId: string): Promise<UserProfileCache> {
  const response = await fetch("/api/profile-cache", { cache: "no-store" });
  if (!response.ok) throw await responseError(response, "Could not load your saved profile.");
  const profile = await response.json() as UserProfileCache;
  if (!isRecord(profile) || profile.userId !== userId) throw new Error("The saved profile does not match the signed-in account.");
  await saveProfileCache(profile);
  return profile;
}

async function signedInAccount(): Promise<{ userId: string; username: string }> {
  const response = await fetch("/api/auth/session", { cache: "no-store" });
  if (!response.ok) throw await responseError(response, "Could not read the signed-in Lichess account.");
  const session: unknown = await response.json();
  if (
    !isRecord(session) ||
    !isRecord(session.user) ||
    typeof session.user.id !== "string" ||
    typeof session.user.name !== "string"
  ) {
    throw new Error("The signed-in Lichess account is unavailable.");
  }
  return { userId: session.user.id, username: session.user.name };
}
