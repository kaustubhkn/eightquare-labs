"use client";

import { useState } from "react";
import type { FlaggedMove, PivotMoveAttribution } from "@/types";
import { OpponentPanel } from "./opponentPanel";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";

function pivotRankLabel(pivot: PivotMoveAttribution): string {
  if (pivot.wasTopEngineChoice) return "Engine's top choice";
  if (pivot.wasInTopN) return "Within engine's top 3";
  // multiPV only searched the top 3 lines, so a miss outside that window has
  // no recorded rank — reporting a specific "how far outside" number here
  // would be invented, not measured.
  return "Outside engine's top 3 (exact rank not evaluated)";
}

const SEVERITY_LABEL: Record<FlaggedMove["severity"], string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

function formatSentence(flag: FlaggedMove): string {
  return flag.explanation;
}

const FLAG_TYPE_LABEL: Record<FlaggedMove["flagType"], string> = {
  decision_error: "Unrecovered evaluation loss",
  evaluation_cascade: "Multi-move evaluation loss",
  collapse: "Fast-move collapse",
  pattern_repeat: "Recurring weakness",
  tilt_cascade: "Multi-move evaluation loss",
  time_paradox: "Slow-move blunder",
};

export default function VerdictCard({
  flag,
  opponentLabel,
  opponentUsername,
  authenticatedUserId,
  onJump,
  onDismiss,
  onReplay, // NEW, Step 10 — optional so this stays backward compatible if a caller doesn't pass it
  pivotMove, // NEW, Step 3 — caller-resolved (list lookup or flag.pivotMove during replay); null until loaded
  pivotLoading,
  onLoadPivot, // NEW, Step 3 — optional; omit to hide the pivot section entirely
}: {
  flag: FlaggedMove;
  opponentLabel?: string;
  opponentUsername?: string;
  authenticatedUserId: string | null;
  onJump: () => void;
  onDismiss: () => void;
  onReplay?: () => void;
  pivotMove?: PivotMoveAttribution | null;
  pivotLoading?: boolean;
  onLoadPivot?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [pivotExpanded, setPivotExpanded] = useState(false);

  return (
    <Card as="article" className="p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold"><span className="notation">{flag.moveNumber}. {flag.san}</span>{opponentLabel && <span className="ml-2 font-normal text-ink-3">{opponentLabel}</span>}</h3>
        <Pill variant={flag.severity === "high" ? "negative" : flag.severity === "medium" ? "primary" : "info"}>{flag.cpLoss === null ? SEVERITY_LABEL[flag.severity] : `−${(flag.cpLoss / 100).toFixed(1)}`}</Pill>
      </div>
      <p className="mt-2 text-sm text-ink-2">{formatSentence(flag)}</p>
      <p className="mt-1 text-xs text-ink-3">
        {FLAG_TYPE_LABEL[flag.flagType]}
        {flag.timeSpentSec > 0 && `, played in ${flag.timeSpentSec.toFixed(1)}s`}
        {(flag.evalConfidence === "degraded" || flag.evalConfidence === "degraded_mate_only") && ". Shallower analysis, treat as a hint"}
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Button type="button" onClick={onJump}>Show</Button>
        <Button type="button" variant="ghost" onClick={onDismiss}>Dismiss</Button>
        {onReplay && (
          <Button type="button" variant="primary" onClick={onReplay}>Play from here</Button>
        )}
        {opponentUsername && (
          <Button type="button" variant="ghost" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Hide opponent" : "About opponent"}
          </Button>
        )}
        {onLoadPivot && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setPivotExpanded((v) => !v);
              if (!pivotMove) onLoadPivot();
            }}
          >
            {pivotExpanded ? "Hide turning point" : "Turning point"}
          </Button>
        )}
      </div>

      {expanded && opponentUsername && (
        <OpponentPanel opponentUsername={opponentUsername} userId={authenticatedUserId} />
      )}

      {pivotExpanded && (
        <div className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-ink-2">
          {pivotMove === undefined || pivotMove === null ? (
            <div>{pivotLoading ? "Loading pivot analysis…" : "Pivot analysis unavailable for this flag."}</div>
          ) : (
            <>
              <div>
                Pivot: {pivotMove.san} (move {Math.floor(pivotMove.ply / 2) + 1})
              </div>
              <div>{pivotRankLabel(pivotMove)}</div>
              {pivotMove.wasInTopN && !pivotMove.wasTopEngineChoice && (
                <div>Eval gap to engine&apos;s best: {(pivotMove.evalShiftCp / 100).toFixed(2)} pawns</div>
              )}
              <div>
                Position complexity {pivotMove.complexityDelta >= 0 ? "increased" : "decreased"} by{" "}
                {Math.abs(pivotMove.complexityDelta)}{" "}
                {Math.abs(pivotMove.complexityDelta) === 1 ? "reply" : "replies"} after this move
              </div>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
