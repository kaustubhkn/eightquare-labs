import type { MostExpensiveMove as MostExpensiveMoveData } from "@/lib/dashboard/getSignatureSignals";
import Button from "@/components/ui/Button";

export default function MostExpensiveMove({ move }: { move: MostExpensiveMoveData | null }) {
  if (!move) return null;
  return <section>
    <h2 className="text-lg font-semibold">Your costliest move: <span className="notation">{move.san}</span></h2>
    <p className="mt-1 text-sm text-ink-2">Move {move.moveNumber} against {move.opponentUsername}. It gave away {(move.cpLoss / 100).toFixed(1)} pawns.</p>
    <Button href={`/dashboard/games/${move.gameId}?ply=${move.ply}`} className="mt-4">Look at it again</Button>
  </section>;
}
