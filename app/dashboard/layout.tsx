import { Suspense, type ReactNode } from "react";
import { auth } from "@/lib/ui/session";
import { redirect } from "next/navigation";
import { getSessionUserId } from "@/lib/auth/session";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import { prisma } from "@/lib/prisma";
import AutoSyncOnBind from "@/components/dashboard/AutoSyncOnBind";
import SourceFilter from "@/components/dashboard/SourceFilter";
import { LeftRail } from "@/components/dashboard/LeftRail";
import PageTransition from "@/components/dashboard/PageTransition";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="min-h-dvh lg:flex">
      <Suspense fallback={<div className="hidden w-56 shrink-0 border-r border-line lg:block" />}>
        <LeftRail account={<Suspense fallback={null}><AccountName /></Suspense>} />
      </Suspense>
      <main className="mx-auto w-full min-w-0 max-w-[77.5rem] flex-1 pb-28 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-5 short:pb-20 short:pt-2 sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:px-10 lg:pb-16 lg:pt-9">
        <Suspense fallback={<DashboardPageFallback />}>
          <AuthenticatedDashboard><PageTransition>{children}</PageTransition></AuthenticatedDashboard>
        </Suspense>
      </main>
    </div>
  );
}

async function AccountName() {
  return await (async () => { const user = (await auth())?.user; return user?.username ?? user?.name ?? null; })();
}

async function AuthenticatedDashboard({ children }: { children: ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const userId = getSessionUserId(session);
  const [accounts, user, source] = await Promise.all([
    userId ? prisma.chessAccount.findMany({ where: { userId, isVerified: true }, select: { provider: true, backfillComplete: true } }) : [],
    userId ? prisma.user.findUnique({ where: { id: userId }, select: { historyBackfillComplete: true, lichessId: true } }) : null,
    resolveSourceFilter(),
  ]);
  // An import that has not finished picks up where it left off.
  const importing = accounts.length > 0 ? accounts.some((account) => !account.backfillComplete) : Boolean(user?.lichessId && !user.historyBackfillComplete);
  return <>
    <Suspense fallback={null}><AutoSyncOnBind needed={importing} /></Suspense>
    {accounts.length > 1 && <SourceFilter initial={source} />}
    {children}
  </>;
}
