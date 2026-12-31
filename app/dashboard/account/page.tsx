import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/ui/session";
import { getSessionUserId } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/demo/mode";
import { prisma } from "@/lib/prisma";
import AccountActions from "@/components/dashboard/AccountActions";
import AnalysisPanel from "@/components/dashboard/AnalysisPanel";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import ChessAccounts from "@/components/dashboard/ChessAccounts";
import ImportGame from "@/components/dashboard/ImportGame";
import { SyncPanel } from "@/components/dashboard/SyncPanel";
import PageHeader from "@/components/ui/PageHeader";
import SectionHead from "@/components/ui/SectionHead";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return <Suspense fallback={<DashboardPageFallback />}><AccountPageContent /></Suspense>;
}

async function AccountPageContent() {
  const userId = getSessionUserId(await auth());
  if (!userId) redirect("/login");
  const [user, totalGames, analysedGames, accounts] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { username: true, email: true } }),
    prisma.game.count({ where: { userId } }),
    prisma.game.count({ where: { userId, eval: { isNot: null } } }),
    prisma.chessAccount.findMany({ where: { userId }, select: { provider: true, username: true, isVerified: true } }),
  ]);
  if (!user) return <p className="text-sm text-ink-2">Your account is still being set up. Refresh in a moment.</p>;

  return <div className="space-y-12">
    <PageHeader title={user.username} description={isDemoMode
      ? "You are in the demo. The games are samples, and anything you do here is forgotten when the server restarts."
      : `${totalGames.toLocaleString("en")} games saved, ${analysedGames.toLocaleString("en")} analysed.`} />

    <section id="game-sync" className="scroll-mt-6">
      <SectionHead title="Your games">Sync brings in what you have played since last time. Analysis then looks for the moves that cost you.</SectionHead>
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <SyncPanel initialTotalGames={totalGames} />
          <AnalysisPanel userId={userId} waiting={totalGames - analysedGames} />
        </div>
        {!isDemoMode && <ChessAccounts accounts={accounts} />}
      </div>
      <div className="mt-6"><ImportGame /></div>
    </section>

    <AccountActions email={user.email} canAddEmail={!isDemoMode && process.env.NODE_ENV !== "production"} />
  </div>;
}
