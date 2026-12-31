import type { Config } from "@netlify/functions";
import { readNetlifyDatabase } from "../../lib/netlifyDatabase";

// Background functions may run for 15 minutes. Stop taking new games before that.
const TAKE_JOBS_FOR_MS = 9 * 60_000;

/** The same work as /api/cron/vanity-evaluations, with room for longer games. */
export default async (request: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    console.warn("Refused: wrong or missing key.");
    return;
  }
  readNetlifyDatabase();
  const { processNextVanityEvaluation } = await import("../../lib/matching/vanityEvaluationQueue");
  const startedAt = Date.now();
  let claimed = 0;
  let completed = 0;
  while (Date.now() - startedAt < TAKE_JOBS_FOR_MS) {
    const result = await processNextVanityEvaluation();
    if (!result.claimed) break;
    claimed++;
    if (result.completed) completed++;
  }
  console.log(`Took ${claimed} games, finished ${completed}.`);
};

export const config: Config = { background: true, path: "/internal/analyse-queue" };
