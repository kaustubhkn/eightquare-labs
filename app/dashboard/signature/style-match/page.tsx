import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { isStyleVector, PHASES, type MatchPhase, type PhaseVectorCalibration, type StyleVector, type VectorCalibration } from "@/lib/matching/vectorSchema";
import StyleMatchAnalysis, { type StyleMatchGame } from "@/components/dashboard/StyleMatchAnalysis";
import type { EvalPoint } from "@/types";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";

export const metadata: Metadata = { title: "Style match" };

const PAGE_SIZE = 10;

function jsonNumberArray(value: unknown): number[] | null {
  return Array.isArray(value) && value.every((entry) => typeof entry === "number" && Number.isFinite(entry))
    ? value : null;
}

function readEvalPoints(value: unknown): EvalPoint[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): EvalPoint[] => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return [];
    const point = entry as Partial<EvalPoint>;
    const validNullable = (item: unknown) => item === null || typeof item === "number";
    if (!Number.isInteger(point.ply) || !validNullable(point.cpBefore) || !validNullable(point.cpAfter)
      || !validNullable(point.mateBefore) || !validNullable(point.mateAfter) || typeof point.depth !== "number"
      || !(point.bestMoveUci === null || typeof point.bestMoveUci === "string")) return [];
    return [point as EvalPoint];
  });
}

export default function SignatureStyleMatchPage(props: { searchParams: Promise<{ page?: string }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><SignatureStyleMatchPageContent {...props} /></Suspense>;
}

async function SignatureStyleMatchPageContent({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const [session, query] = await Promise.all([auth(), searchParams]);
  const userId = getSessionUserId(session);
  if (!userId) redirect("/login");
  const requestedPage = query.page && /^\d+$/.test(query.page) ? Math.max(1, Number(query.page)) : 1;
  const [totalStyleMatchGames, profileRows, calibrationRows] = await Promise.all([
    prisma.game.count({ where: { userId, result: "win" } }),
    prisma.bigshotPhaseProfile.findMany({
      include: { bigshot: { select: { name: true } } },
      orderBy: [{ bigshot: { name: "asc" } }, { phase: "asc" }],
    }),
    prisma.bigshotVectorCalibration.findMany(),
  ]);
  const pages = Math.max(1, Math.ceil(totalStyleMatchGames / PAGE_SIZE));
  const page = Math.min(requestedPage, pages);
  const gameRows = await prisma.game.findMany({
    where: { userId, result: "win" },
    orderBy: [{ lichessCreatedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true, opponentUsername: true, opponentRating: true, playerRating: true, playerColor: true,
      moves: true, clocks: true, clockInitialSec: true, clockIncrementSec: true, openingName: true,
      openingEco: true, rated: true, speed: true, lichessCreatedAt: true,
      eval: { select: { points: true, engineVersion: true, evaluatedAt: true } },
      vanityEvaluationJob: { select: { status: true } },
    },
  });
  const games: StyleMatchGame[] = gameRows.map((game) => ({
    id: game.id,
    opponentUsername: game.opponentUsername,
    opponentRating: game.opponentRating,
    playerRating: game.playerRating,
    playerColor: game.playerColor === "black" ? "black" : "white",
    moves: Array.isArray(game.moves) ? game.moves.filter((move): move is string => typeof move === "string") : [],
    clocks: jsonNumberArray(game.clocks),
    clockInitialSec: game.clockInitialSec,
    clockIncrementSec: game.clockIncrementSec,
    openingName: game.openingName,
    openingEco: game.openingEco,
    rated: game.rated,
    speed: game.speed,
    createdAt: game.lichessCreatedAt?.toISOString() ?? null,
    evaluation: game.eval ? {
      points: readEvalPoints(game.eval.points),
      engineVersion: game.eval.engineVersion,
      evaluatedAt: game.eval.evaluatedAt.toISOString(),
    } : null,
    evaluationStatus: game.vanityEvaluationJob?.status ?? null,
  }));

  const profiles = profileRows.flatMap((row) =>
    PHASES.includes(row.phase as MatchPhase) && isStyleVector(row.vector)
      ? [{ bigshotId: row.bigshotId, bigshotName: row.bigshot.name, phase: row.phase as MatchPhase, vector: row.vector as StyleVector }]
      : [],
  );
  const calibrationEntries = calibrationRows.flatMap((row) =>
    PHASES.includes(row.phase as MatchPhase) && isStyleVector(row.means) && isStyleVector(row.stdDevs)
      ? [[row.phase as MatchPhase, { means: row.means as StyleVector, stdDevs: row.stdDevs as StyleVector, sampleSize: row.sampleSize }] as const]
      : [],
  );
  const calibrationMap = new Map<MatchPhase, PhaseVectorCalibration>(calibrationEntries);
  const calibration = PHASES.every((phase) => calibrationMap.has(phase))
    ? Object.fromEntries(PHASES.map((phase) => [phase, calibrationMap.get(phase)!])) as VectorCalibration
    : null;
  const profileReady = profiles.length === 90 && calibration !== null;

  return <div className="space-y-7">
    <PageHeader title="Style match" description="Pick a win and see which of 30 famous players it most resembles, phase by phase." />
    {totalStyleMatchGames === 0 ? <Card variant="dashed" className="px-6 py-12 text-center">
      <p className="text-lg">No wins saved yet</p>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-ink-3">Sync your games and your wins will appear here.</p>
      <Button href="/dashboard/account#game-sync" variant="primary" className="mt-5">Sync games</Button>
    </Card> : <>
      <StyleMatchAnalysis games={games} profiles={profiles} calibration={profileReady ? calibration : null} />
      {pages > 1 && <nav aria-label="Win pages" className="flex items-center justify-between text-sm">
        {page > 1 ? <Button size="md" href={`/dashboard/signature/style-match?page=${page - 1}`}>Newer</Button> : <Button size="md" disabled disabledCursor="default">Newer</Button>}
        <span className="notation text-ink-2">{page} of {pages}</span>
        {page < pages ? <Button size="md" href={`/dashboard/signature/style-match?page=${page + 1}`}>Older</Button> : <Button size="md" disabled disabledCursor="default">Older</Button>}
      </nav>}
    </>}
  </div>;
}
