/** Safe in client components: the original lives beside database code. */
export function heatmapDrilldownHref(phase: "opening" | "middlegame" | "endgame", severity: "low" | "medium" | "high"): string {
  return `/dashboard/games?${new URLSearchParams({ phase, severity }).toString()}`;
}
