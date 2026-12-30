import { useOpponentFeatures } from "../../lib/useOpponentFeatures";

interface OpponentPanelProps {
  opponentUsername: string;
  userId: string | null;
}

/**
 * Collapsible-by-usage opponent features block. Lazy-loads on mount of
 * THIS component — the parent (VerdictCard) is expected to only mount
 * this when the user expands a card, which is what makes it "on demand"
 * rather than fetched for every flagged move up front.
  */
export function OpponentPanel({ opponentUsername, userId }: OpponentPanelProps) {
  const { features, loading, error, load } = useOpponentFeatures(userId);

  // Fire the load on first render. Not wrapped in a useEffect with an
  // explicit mount guard because the parent already controls mount/unmount
  // (expand/collapse), so "mounted" IS the trigger.
  if (!features && !loading && !error) {
    load(opponentUsername);
  }

  if (loading) return <div className="mt-3 text-xs text-ink-3">Loading opponent profile…</div>;
  if (error) return <div className="mt-3 text-xs text-warn">Could not load opponent profile: {error}</div>;
  if (!features) return null;

  if (features.gamesAnalyzed === 0) {
    return <div className="mt-3 text-xs text-ink-3">No recent rated rapid games found for {opponentUsername}.</div>;
  }

  return (
    <div className="mt-3 border-t border-line pt-3 text-xs text-ink-2">
      <p className="text-sm text-ink"><strong className="font-semibold">{features.username}</strong>{features.avgRating !== null && <span className="notation ml-1.5 text-ink-3">{Math.round(features.avgRating)}</span>}</p>
      <p>From {features.gamesAnalyzed} recent games: trades queens {(features.queenTradeRate * 100).toFixed(0)}% of the time, aggression {(features.aggressionIndex * 100).toFixed(0)} out of 100.</p>
      <ul className="mt-2 space-y-0.5">
        {features.mostCommonOpenings.map((opening) => <li key={`${opening.eco}:${opening.name}`} className="flex justify-between gap-3"><span>{opening.name}</span><span className="notation">{opening.count}</span></li>)}
      </ul>
    </div>
  );
}
