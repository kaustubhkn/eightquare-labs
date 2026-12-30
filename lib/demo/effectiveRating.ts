import type { EffectiveRatingSignal } from "../opponent/effectiveRating";

export type { EffectiveRatingSignal };
const none: EffectiveRatingSignal = { fires: false, gamesCount: 0, avgRating: null };

/** Sample opponents are invented, so there is no real history for Maia to copy. */
export async function getEffectiveRatingSignals(_userId: string, opponentUsernames: string[]): Promise<Map<string, EffectiveRatingSignal>> {
  return new Map(opponentUsernames.map((name) => [name.trim().toLowerCase(), none]));
}
export async function getEffectiveRatingSignal(): Promise<EffectiveRatingSignal> { return none; }
