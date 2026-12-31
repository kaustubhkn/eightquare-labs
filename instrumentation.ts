/** Runs once when a server starts, before it answers anything. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") return;
  const { readNetlifyDatabase } = await import("./lib/netlifyDatabase");
  readNetlifyDatabase();
}
