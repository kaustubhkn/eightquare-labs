import type { ReactNode } from "react";
import { SubTabs } from "@/components/dashboard/SubTabs";
import { SIGNATURE_NAV } from "@/lib/ui/navigation";

export default function SignatureLayout({ children }: { children: ReactNode }) {
  return <>
    <SubTabs items={SIGNATURE_NAV} ariaLabel="Signature sections" />
    {children}
  </>;
}
