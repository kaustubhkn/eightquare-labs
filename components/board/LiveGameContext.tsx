export default function LiveGameContext({ phase, timeSpentSec, phaseAvgSec, opponentUsername }: {
  phase: string;
  timeSpentSec: number;
  phaseAvgSec: number;
  opponentUsername: string;
}) {
  return <p className="mt-2 text-sm text-ink-2">
    You took <span className="notation text-ink">{timeSpentSec.toFixed(1)}s</span>. Your {phase} average against {opponentUsername} was <span className="notation text-ink">{phaseAvgSec.toFixed(1)}s</span>.
  </p>;
}
