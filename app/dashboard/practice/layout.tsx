import type { ReactNode } from "react";
import { SubTabs } from "@/components/dashboard/SubTabs";
import { PRACTICE_NAV } from "@/lib/ui/navigation";

export default function PracticeLayout({ children }: { children: ReactNode }) {
  return <>
    <SubTabs items={PRACTICE_NAV} ariaLabel="Practice sections" />
    {children}
  </>;
}
