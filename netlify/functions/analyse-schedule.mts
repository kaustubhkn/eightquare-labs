import type { Config } from "@netlify/functions";

/** Wakes the worker. Scheduled functions stop after 30 seconds, so it does no work itself. */
export default async () => {
  const secret = process.env.CRON_SECRET;
  if (!secret || !process.env.URL) throw new Error("CRON_SECRET is not set.");
  const response = await fetch(new URL("/internal/analyse-queue", process.env.URL), {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  if (!response.ok) throw new Error(`The worker did not start: ${response.status}`);
};

// Every six hours, in UTC. Each run wakes the database, which uses Netlify credits.
export const config: Config = { schedule: "0 */6 * * *" };
