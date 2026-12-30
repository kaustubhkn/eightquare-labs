import type { ComebackIndex as ComebackIndexData } from "@/lib/dashboard/getSignatureSignals";

export default function ComebackIndex({ data }: { data: ComebackIndexData }) {
  if (data.evaluatedWinCount === 0 || data.comebackWinCount === 0) return null;
  return <section>
    <h2 className="text-lg font-semibold">{data.comebackWinCount} of your {data.evaluatedWinCount} analysed wins {data.comebackWinCount === 1 ? "was a comeback" : "were comebacks"}</h2>
    <p className="mt-1 text-sm text-ink-2">You were at least two pawns down, or facing a forced mate, and still won.</p>
  </section>;
}
