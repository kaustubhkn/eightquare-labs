import type { BlunderHourStats } from "@/lib/dashboard/getSignatureSignals";

function formatUtcHour(hour: number): string {
  return `${hour.toString().padStart(2, "0")}:00 UTC`;
}

export default function BlunderHour({ data }: { data: BlunderHourStats }) {
  if (!data.worstHour || !data.bestHour || data.worstHour.hour === data.bestHour.hour) return null;
  return <section>
    <h2 className="text-lg font-semibold">You slip most around {formatUtcHour(data.worstHour.hour)}</h2>
    <p className="mt-1 text-sm text-ink-2">
      {data.worstHour.flagsPerGame.toFixed(1)} flagged moves a game, against {data.bestHour.flagsPerGame.toFixed(1)} around {formatUtcHour(data.bestHour.hour)}. Only hours with five or more games are compared.
    </p>
  </section>;
}
