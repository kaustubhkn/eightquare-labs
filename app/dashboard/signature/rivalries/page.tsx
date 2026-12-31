import type { Metadata } from "next";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { getRivalriesList } from "@/lib/rivalries/getRivalriesList";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Rivalries" };

export default function SignatureRivalriesPage() {
  return <Suspense fallback={<DashboardPageFallback />}><RivalriesPageContent /></Suspense>;
}

async function RivalriesPageContent() {
  const userId = getSessionUserId(await auth());
  const source = await resolveSourceFilter();
  if (!userId) return <p className="text-sm text-ink-2">Sign in to see your rivalries.</p>;
  const rivalries = await getRivalriesList(userId, source);
  return <div className="space-y-6">
    <PageHeader title="Rivalries" description="Opponents who have beaten you more than once. Only you can see this." />
    {rivalries.length === 0 ? <p className="border-y border-line py-14 text-sm text-ink-2">Nobody has beaten you twice yet.</p> : <ol className="divide-y divide-line border-y border-line">
      {rivalries.map((rivalry) => <li key={rivalry.opponentUsername.toLowerCase()}>
        <Link href={`/dashboard/signature/rivalries/${encodeURIComponent(rivalry.opponentUsername)}`} className="grid min-h-16 items-center gap-x-10 gap-y-2 py-4 text-sm hover:bg-ink/[0.03] sm:grid-cols-[14rem_minmax(0,1fr)_auto]">
          <span className="font-semibold">{rivalry.opponentUsername}</span>
          <span className="flex gap-1" aria-hidden="true">
            {(["wins", "draws", "losses"] as const).flatMap((kind) => Array.from({ length: Math.min(rivalry[kind], 20) }, (_, index) => <span key={`${kind}-${index}`} className={`size-3.5 rounded-sm ${kind === "wins" ? "bg-baize" : kind === "losses" ? "bg-flag" : "bg-ink/25"}`} />))}
          </span>
          <span className="text-ink-2">Won {rivalry.wins}, lost {rivalry.losses}, drew {rivalry.draws}</span>
        </Link>
      </li>)}
    </ol>}
  </div>;
}
