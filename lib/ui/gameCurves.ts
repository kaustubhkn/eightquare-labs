import { prisma } from "@/lib/prisma";
import { evalCurve } from "@/lib/ui/evalCurve";
import type { DashboardGame } from "@/lib/dashboard/getGamesData";
import type { EvalPoint } from "@/types";

export type Curve = (number | null)[];

/** Position scores for the game strips, keyed by saved game id. */
export async function getGameCurves(userId: string, games: Pick<DashboardGame, "id" | "moveCount" | "playerColor">[]): Promise<Map<string, Curve>> {
  if (games.length === 0) return new Map();
  const rows = await prisma.gameEval.findMany({
    where: { gameId: { in: games.map((game) => game.id) }, game: { userId } },
    select: { gameId: true, points: true },
  });
  const byId = new Map(games.map((game) => [game.id, game]));
  const curves = new Map<string, Curve>();
  for (const row of rows) {
    const game = byId.get(row.gameId);
    if (!game || !Array.isArray(row.points) || row.points.length === 0) continue;
    const points = (row.points as unknown[]).filter((point): point is EvalPoint =>
      typeof point === "object" && point !== null && Number.isInteger((point as EvalPoint).ply));
    curves.set(row.gameId, evalCurve(points, game.moveCount, game.playerColor === "black" ? "black" : "white"));
  }
  return curves;
}
