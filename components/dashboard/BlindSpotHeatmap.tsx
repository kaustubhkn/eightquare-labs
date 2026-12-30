"use client";

import { useState } from "react";
import type { BiasData, HeatmapTheme, SquareView } from "@/lib/bias/getBiasData";
import Toggle from "@/components/ui/Toggle";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";

const THEMES: { id: HeatmapTheme; label: string }[] = [
  { id: "blunderDensity", label: "Blunder density" },
  { id: "timePressure", label: "Time pressure" },
  { id: "accuracy", label: "Accuracy" },
];

function heatColor(value: number): string {
  return `color-mix(in oklab, var(--flag) ${HEAT_STEPS[heatStep(value)]}%, var(--sheet))`;
}

// Five steps are easier to tell apart than a gradient, and each one keeps the
// square's name readable.
const HEAT_STEPS = [14, 28, 42, 56, 100] as const;
function heatStep(value: number): number {
  return Math.min(HEAT_STEPS.length - 1, Math.floor(Math.max(0, Math.min(1, value)) * HEAT_STEPS.length));
}

function squaresInBoardOrder(squares: SquareView[]) {
  const byName = new Map(squares.map((square) => [square.square, square]));
  return Array.from({ length: 64 }, (_, index) => {
    const file = String.fromCharCode(97 + index % 8);
    const rank = 8 - Math.floor(index / 8);
    return byName.get(`${file}${rank}`)!;
  });
}

function gamesHref(square: SquareView) {
  if (!square.flaggedPositions.length) return null;
  const positions = square.flaggedPositions.slice(0, 50);
  const params = new URLSearchParams({
    gameIds: [...new Set(positions.map((position) => position.gameId))].join(","),
    occurrences: positions.map((position) => `${position.gameId}:${position.ply}`).join(","),
    occurrenceCount: String(square.flaggedCount),
  });
  return `/dashboard/games?${params.toString()}`;
}

function focusForTheme(theme: HeatmapTheme, squares: SquareView[]) {
  if (theme === "blunderDensity") {
    const totalFlags = squares.reduce((sum, square) => sum + square.flaggedCount, 0);
    const square = [...squares].sort((a, b) => b.flaggedCount - a.flaggedCount)[0];
    return square?.flaggedCount ? {
      label: "Your most flagged square",
      square,
      detail: `${Math.round(square.flaggedCount / totalFlags * 100)}% of your flagged moves landed here`,
    } : null;
  }
  if (theme === "timePressure") {
    const totalUnder30 = squares.reduce((sum, square) => sum + square.under30Count, 0);
    const square = [...squares].sort((a, b) => b.under30Count - a.under30Count)[0];
    return square?.under30Count ? {
      label: "Most rushed square",
      square,
      detail: `${square.under30Count} of ${totalUnder30} moves made with under 30 seconds` ,
    } : null;
  }
  const eligible = squares.filter((square) => square.moveCount >= 5);
  const square = [...eligible].sort((a, b) => (1 - a.flaggedCount / a.moveCount) - (1 - b.flaggedCount / b.moveCount))[0];
  return square ? {
    label: "Least accurate square",
    square,
    detail: `${Math.round(square.flaggedCount / square.moveCount * 100)}% of moves here were flagged`,
  } : null;
}

function GhostBoard() {
  const squares = Array.from({ length: 64 }, (_, index) => {
    const file = String.fromCharCode(97 + index % 8);
    const rank = 8 - Math.floor(index / 8);
    return `${file}${rank}`;
  });
  return <div aria-hidden="true" className="mx-auto grid aspect-square w-full max-w-[25rem] grid-cols-8 overflow-hidden rounded-lg border border-line opacity-30">
    {squares.map((square) => <div key={square} className="flex items-end justify-end border border-line bg-transparent p-1 notation text-2xs text-ink">{square}</div>)}
  </div>;
}

function SquareDetails({ square, flagOnly }: { square: SquareView; flagOnly: boolean }) {
  const href = gamesHref(square);
  const rows = [
    ["Flagged", flagOnly ? `${square.flaggedCount} moves` : `${square.flaggedCount} of ${square.moveCount} moves`],
    square.avgCpLoss !== null && ["Average cost", `${(square.avgCpLoss / 100).toFixed(1)} pawns`],
    square.clockDataCount > 0 && ["Under 30 seconds", `${square.under30Count} of ${square.clockDataCount} moves`],
  ].filter((row): row is [string, string] => Array.isArray(row));
  return <div>
    <dl className="divide-y divide-line text-sm">
      {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-2"><dt className="text-ink-2">{label}</dt><dd className="notation">{value}</dd></div>)}
    </dl>
    {href && <Button href={href} className="mt-4">{square.flaggedCount === 1 ? "See the game" : "See the games"}</Button>}
  </div>;
}

export default function BlindSpotHeatmap({
  data,
  initialTheme = "blunderDensity",
  showThemeControls = true,
}: {
  data: BiasData;
  initialTheme?: HeatmapTheme;
  showThemeControls?: boolean;
}) {
  const [theme, setTheme] = useState<HeatmapTheme>(initialTheme);
  const [hovered, setHovered] = useState<SquareView | null>(null);
  const [selectedSquareName, setSelectedSquareName] = useState<string | null>(null);
  const visibleThemes = THEMES.filter((item) => (data.availableThemes ?? THEMES.map((entry) => entry.id)).includes(item.id));
  const activeTheme = visibleThemes.some((item) => item.id === theme) ? theme : visibleThemes[0]?.id ?? "blunderDensity";
  const squares = data.squares[activeTheme];
  const orderedSquares = squaresInBoardOrder(squares);
  const focus = focusForTheme(activeTheme, squares);
  const selectedSquare = hovered ?? squares.find((square) => square.square === selectedSquareName) ?? focus?.square ?? squares[0]!;
  const remaining = Math.max(0, 20 - data.sampleSize);

  if (!data.meetsThreshold) {
    return <Card className="grid items-center gap-5 p-4 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] sm:p-6">
      <GhostBoard />
      <div className="text-center sm:text-left">
        <p className="text-sm font-medium text-ink">Not enough moves to map yet</p>
        <p className="mt-2 text-xs leading-5 text-ink-2">The board fills in after 20 flagged moves. You have {data.sampleSize}{remaining ? `, so ${remaining} to go` : ""}.</p>
        <Button href="/dashboard/account#game-sync" variant="primary" size="md" className="mt-4">Sync games</Button>
      </div>
    </Card>;
  }

  return <div>
    {showThemeControls && visibleThemes.length > 1 && <div className="mb-5"><Toggle value={activeTheme} options={visibleThemes.map((item) => ({ value: item.id, label: item.label }))} onChange={(theme) => { setTheme(theme); setHovered(null); setSelectedSquareName(null); }} ariaLabel="Heatmap view" /></div>}

    <div className="grid max-w-5xl items-start gap-6 wide:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]">
      <div>
        <div className="grid aspect-square w-full grid-cols-8 overflow-hidden rounded-lg" role="group" aria-label={`${activeTheme} chessboard heatmap`} onMouseLeave={() => setHovered(null)}>
          {orderedSquares.map((square) => {
            const pressureMode = activeTheme === "timePressure";
            const signalCount = pressureMode ? square.under30Count : square.flaggedCount;
            const active = signalCount > 0 && (data.flagOnly || square.moveCount > 0 || pressureMode && square.clockDataCount > 0);
            const colorValue = activeTheme === "accuracy" ? 1 - square.value : square.value;
            const description = activeTheme === "timePressure"
              ? `${square.square}: ${square.under30Count} moves under 30 seconds from ${square.clockDataCount} clocked moves`
              : `${square.square}: ${square.flaggedCount} flagged moves from ${square.moveCount} total moves`;
            const href = gamesHref(square);
            const isSelected = square.square === selectedSquareName;
            const className = `flex aspect-square items-center justify-center notation text-2xs text-ink ${isSelected ? "z-10 outline outline-2 outline-baize" : ""} focus:z-10 focus:outline focus:outline-2 focus:outline-baize ${href ? "cursor-pointer" : "cursor-default"}`;
            const lightSquare = (square.square.charCodeAt(0) + Number(square.square[1])) % 2 === 1;
            const style = { backgroundColor: active ? heatColor(colorValue) : lightSquare ? "var(--sheet)" : "var(--well)", color: active && heatStep(colorValue) === HEAT_STEPS.length - 1 ? "var(--sheet)" : undefined };
            const events = {
              onMouseEnter: () => setHovered(square),
              onFocus: () => setHovered(square),
              onBlur: () => setHovered(null),
            };
            return <button key={square.square} type="button" {...events} onClick={() => { setSelectedSquareName(square.square); setHovered(null); }} style={style} className={className}
              aria-label={`${description}${href ? "; activate to review source games" : ""}`} title={description}>{active || isSelected ? square.square : ""}</button>;
          })}
        </div>
        <div className="mt-3 flex items-center gap-2 text-2xs text-ink-3">
          <span>Low</span><span className="flex h-2.5 flex-1 gap-px overflow-hidden rounded-sm">{HEAT_STEPS.map((step, index) => <span key={step} className="flex-1" style={{ backgroundColor: heatColor(index / HEAT_STEPS.length) }} />)}</span><span>High</span>
        </div>
      </div>

      <aside className="space-y-3">
<section className="min-h-[18rem]">
          <p className="notation text-6xl leading-none text-flag">{selectedSquare.square}</p>
          <p className="mb-4 mt-2 text-sm text-ink-2">{selectedSquare.square === focus?.square.square ? `${focus.label}. ${focus.detail}` : "Selected square"}</p>
          <SquareDetails square={selectedSquare} flagOnly={data.flagOnly ?? false} />
        </section>

        <p className="text-xs text-ink-3">From {data.sampleSize} flagged moves. Select a square for its games.</p>
      </aside>
    </div>
  </div>;
}
