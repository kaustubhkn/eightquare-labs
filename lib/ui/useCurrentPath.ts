"use client";

import { useState, type MouseEvent } from "react";
import { usePathname } from "next/navigation";

/** Where you are, or where you have just asked to go: the marker answers a click at once. */
export function useCurrentPath() {
  const pathname = usePathname();
  const [asked, setAsked] = useState<{ from: string; to: string } | null>(null);
  // Once the address has moved on, forget the request, or Back would revive it.
  if (asked && asked.from !== pathname) setAsked(null);
  const onClickCapture = (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (link && link.origin === location.origin) setAsked({ from: pathname, to: link.pathname });
  };
  return { path: asked?.from === pathname ? asked.to : pathname, onClickCapture };
}
