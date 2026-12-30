"use client";

import Link from "next/link";
import { useCurrentPath } from "@/lib/ui/useCurrentPath";
import { useGlide } from "@/lib/ui/useGlide";
import { isActivePath, type NavItem } from "@/lib/ui/navigation";

/** Section links for small screens. The sidebar lists the same links from lg up. */
export function SubTabs({ items, ariaLabel }: { items: readonly NavItem[]; ariaLabel: string }) {
  const { path: pathname, onClickCapture } = useCurrentPath();
  const [groupRef, markRef] = useGlide<HTMLDivElement>(pathname, "[aria-current=page]");
  return <nav onClickCapture={onClickCapture} aria-label={ariaLabel} className="mb-6 overflow-x-auto [scrollbar-width:none] lg:hidden">
    <div ref={groupRef} className="glide glide-line relative flex min-w-max gap-5 border-b border-line">
      <span ref={markRef} aria-hidden="true" className="glide-mark border-b-2 border-baize" />
      {items.map((item) => {
        const active = isActivePath(item, pathname);
        return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
          className={`relative -mb-px flex min-h-11 items-center text-xs ${active ? "font-semibold text-ink" : "text-ink-2"}`}>{item.label}</Link>;
      })}
    </div>
  </nav>;
}
