/**
 * Netlify hands out its database address as NETLIFY_DB_URL. Prisma reads
 * DATABASE_URL, so copy it over unless one was set by hand.
 */
export function readNetlifyDatabase(): void {
  const address = process.env.NETLIFY_DB_URL;
  if (process.env.DATABASE_URL || !address) return;
  const url = new URL(address);
  // Every server copy opens its own connections, so keep each one small.
  if (!url.searchParams.has("connection_limit")) url.searchParams.set("connection_limit", "3");
  if (url.hostname.includes("-pooler")) url.searchParams.set("pgbouncer", "true");
  process.env.DATABASE_URL = url.toString();
}
