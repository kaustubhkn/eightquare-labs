import { Suspense, type ReactNode } from "react";
import { auth } from "@/lib/ui/session";
import { redirect } from "next/navigation";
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
  return (await auth())?.user?.name ?? null;
}

async function AuthenticatedDashboard({ children }: { children: ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return children;
}
