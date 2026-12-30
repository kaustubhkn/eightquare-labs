/** A short goal drawn as one square per position. */
export default function LockedCard({ current, total, label }: { current: number; total: number; label: string }) {
  const safeTotal = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0;
  const safeCurrent = Number.isFinite(current) ? Math.max(0, Math.min(safeTotal, Math.floor(current))) : 0;

  return <div>
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="text-lg font-semibold">{label}</h2>
      <span className="notation">{safeCurrent} of {safeTotal}</span>
    </div>
    <div className="mt-4 flex gap-1" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={safeTotal} aria-valuenow={safeCurrent}>
      {Array.from({ length: safeTotal }, (_, index) => <span key={index} className={`h-5 flex-1 rounded-sm ${index < safeCurrent ? "bg-baize" : "bg-ink/10"}`} />)}
    </div>
  </div>;
}
