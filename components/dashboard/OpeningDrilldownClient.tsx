"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import PositionSpar from "@/components/board/PositionSpar";
import type { DrilldownNode } from "@/lib/openings/getOpeningDrilldown";

const FIRST_MOVES = 8;

export function OpeningDrilldownClient({ nodes, initialNode }: { nodes: DrilldownNode[]; initialNode: DrilldownNode | null }) {
  const [selected, setSelected] = useState(initialNode);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? nodes : nodes.slice(0, FIRST_MOVES);
  return (
    <div className="grid items-start gap-x-12 gap-y-10 wide:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] short:gap-x-6">
      <div className="order-2 min-w-0 wide:col-start-2 wide:row-start-1">
        <h2 className="text-lg font-semibold">Your moves here</h2>
        <p className="mt-1 text-sm text-ink-2">Pick one to play from the position before it.</p>
        {nodes.length === 0 ? <p className="mt-4 text-sm text-ink-3">No moves of yours in the first seven.</p> : (
          <ol className="mt-4 divide-y divide-line border-y border-line">
            {shown.map((node) => {
              const active = selected?.fenBefore === node.fenBefore && selected.san === node.san;
              return <li key={`${node.ply}-${node.fenBefore}-${node.san}`}>
                <button type="button" onClick={() => setSelected(node)} aria-pressed={active}
                  className={`grid min-h-11 w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 px-2 text-left text-sm ${active ? "bg-ink text-paper" : "hover:bg-ink/[0.05]"}`}>
                  <span className={`notation text-right ${active ? "" : "text-ink-3"}`}>{Math.floor(node.ply / 2) + 1}{node.ply % 2 ? "…" : "."}</span>
                  <span className="notation">{node.san}</span>
                  <span className={`flex items-center gap-3 text-xs ${active ? "" : "text-ink-2"}`}>
                    {node.flaggedCount > 0 && <span className={active ? "" : "text-flag"}>{node.flaggedCount} flagged</span>}
                    <span className="notation w-14 text-right">{node.occurrences} {node.occurrences === 1 ? "time" : "times"}</span>
                  </span>
                </button>
              </li>;
            })}
          </ol>
        )}
        {nodes.length > FIRST_MOVES && <Button className="mt-3" variant="ghost" onClick={() => setShowAll((all) => !all)} aria-expanded={showAll}>{showAll ? "Show fewer" : `Show all ${nodes.length} moves`}</Button>}
      </div>
      {selected ? <div className="order-1 space-y-4 wide:col-start-1 wide:row-start-1">
        <PositionSpar key={`${selected.fenBefore}:${selected.san}`} fen={selected.fenBefore} humanColor={selected.playerColor} maiaRating={selected.maiaRating} humanRating={selected.humanRating} opponentUsername={selected.opponentUsername} effectiveRatingFires={selected.effectiveRatingFires} resolution={selected.resolutionTarget} />
      </div> : <p className="text-sm text-ink-3">No position to play in this opening.</p>}
    </div>
  );
}
