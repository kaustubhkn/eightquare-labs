import type { Metadata } from "next";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { getOpeningDrilldown } from "@/lib/openings/getOpeningDrilldown";
import { OpeningDrilldownClient } from "@/components/dashboard/OpeningDrilldownClient";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";

export const metadata: Metadata = { title: "Opening" };

type OpeningDrilldownPageProps = { params: Promise<{ eco: string }> };

export default function PracticeOpeningDrilldownPage(props: OpeningDrilldownPageProps) {
  return <Suspense fallback={<DashboardPageFallback />}><OpeningDrilldownPageContent {...props} /></Suspense>;
}

async function OpeningDrilldownPageContent({ params }: OpeningDrilldownPageProps) {
  const [{ eco }, session] = await Promise.all([params, auth()]);
  const userId = getSessionUserId(session);
  const source = await resolveSourceFilter();
  if (!userId) notFound();
  if (!/^[A-E]\d{2}$/i.test(eco)) notFound();
  const data = await getOpeningDrilldown(userId, eco.toUpperCase(), source);
  if (!data) notFound();
  const initialNode = data.dangerMove ?? data.nodes[0] ?? null;

  return <div className="space-y-6">
    <PageHeader title={data.openingName ?? data.eco} description={<span className="notation">{data.eco}</span>} aside={<div className="flex flex-wrap gap-2">
      <Button href="/dashboard/practice/openings" variant="ghost">All openings</Button>
      <Button href={`/dashboard/games?${new URLSearchParams({ opening: data.eco, severity: "high" })}`}>Games with big mistakes</Button>
    </div>} />
    <OpeningDrilldownClient nodes={data.nodes} initialNode={initialNode} />
  </div>;
}
