"use client";

import { ViewTransition, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * The old page fades out while the navigation stays put. Whatever arrives in
 * `.page` then animates itself in with CSS, so new content never waits for an
 * animation to finish first.
 */
export default function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <ViewTransition key={pathname} exit="page-out" default="none">
    <div className="page">{children}</div>
  </ViewTransition>;
}
