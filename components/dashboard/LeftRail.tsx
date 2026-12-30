"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import ThemeToggle from "@/components/ui/ThemeToggle";
import Wordmark from "@/components/ui/Wordmark";
import { useCurrentPath } from "@/lib/ui/useCurrentPath";
import { watchNavigation } from "@/lib/ui/useHold";
import { useGlide } from "@/lib/ui/useGlide";
import { isActivePath, PRIMARY_NAV, type NavSection } from "@/lib/ui/navigation";

function NavIcon({ name }: { name: NavSection["icon"] }) {
  const paths = {
    home: <path d="M4 4h16v16H4zM4 12h16M12 4v16" />,
    games: <path d="M5 3h14v18H5zM9 3v18M5 8h14M5 13h14M5 18h14" />,
    practice: <path d="M9 21h6M8 18h8l-1-3H9zM10 15l.6-4.2M14 15l-.6-4.2M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" />,
    signature: <path d="M4 20V10M9.3 20V4M14.7 20v-7M20 20V8" />,
  } as const;
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" className="size-5 shrink-0">{paths[name]}</svg>;
}

export function LeftRail({ account }: { account?: ReactNode }) {
  const { path: pathname, onClickCapture } = useCurrentPath();
  useEffect(watchNavigation, []);
  const [railRef, railMark] = useGlide<HTMLElement>(pathname, "[aria-current=page]");
  const [barRef, barMark] = useGlide<HTMLElement>(pathname, "[aria-current=page]");

  return <>
    <aside ref={railRef} onClickCapture={onClickCapture} className="glide sticky top-0 hidden h-dvh w-56 shrink-0 flex-col overflow-y-auto border-r border-line px-3 pb-3 pt-6 lg:flex">
      <span ref={railMark} aria-hidden="true" className="glide-mark rounded-md bg-ink/[0.07]" />
      <Link href="/dashboard/home" className="mb-7 self-start rounded px-3" aria-label="EightSquare home"><Wordmark /></Link>
      <nav aria-label="Main" className="flex-1">
        <ul className="space-y-0.5">
          {PRIMARY_NAV.map((section) => {
            const active = isActivePath(section, pathname);
            const onSection = pathname === section.href || (active && !section.children);
            return <li key={section.href}>
              <Link href={section.href} aria-current={onSection ? "page" : undefined}
                className={`press relative flex min-h-10 items-center gap-3 rounded-md px-3 text-sm ${active ? "font-semibold text-ink" : "text-ink-2 hover:bg-ink/5 hover:text-ink"}`}>
                <NavIcon name={section.icon} />{section.label}
              </Link>
              {section.children && active && <ul className="appear mb-3 mt-0.5 space-y-px pl-8">
                {section.children.map((item) => {
                  const current = isActivePath(item, pathname);
                  return <li key={item.href}><Link href={item.href} aria-current={current ? "page" : undefined}
                    className={`press relative flex min-h-9 items-center rounded-md px-3 text-xs ${current ? "font-semibold text-ink" : "text-ink-2 hover:bg-ink/5 hover:text-ink"}`}>{item.label}</Link></li>;
                })}
              </ul>}
            </li>;
          })}
        </ul>
      </nav>
      <div className="flex items-center justify-between gap-1 text-xs text-ink-2">
        <Link href="/dashboard/account" aria-current={pathname === "/dashboard/account" ? "page" : undefined} aria-label="Account" className={`press relative flex min-h-11 min-w-0 flex-1 items-center rounded-md px-3 ${pathname === "/dashboard/account" ? "font-semibold text-ink" : "hover:bg-ink/5 hover:text-ink"}`}><span className="truncate">{account}</span></Link>
        <ThemeToggle />
      </div>
    </aside>

    <header className="flex items-center justify-between pl-[max(1rem,env(safe-area-inset-left))] pr-[max(0.25rem,env(safe-area-inset-right))] pt-2 short:pt-0 sm:pl-[max(1.5rem,env(safe-area-inset-left))] lg:hidden">
      <Link href="/dashboard/home" aria-label="EightSquare home" className="rounded py-2"><Wordmark /></Link>
      <span className="flex items-center">
        <Link href="/dashboard/account" aria-label="Account" className="press grid size-11 place-items-center rounded-md text-ink-2 hover:bg-ink/5 hover:text-ink">
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5"><circle cx="10" cy="6.5" r="3.25" /><path d="M3.5 17c.6-3.4 3.1-5.25 6.5-5.25s5.9 1.85 6.5 5.25" /></svg>
        </Link>
        <ThemeToggle />
      </span>
    </header>
    <nav ref={barRef} onClickCapture={onClickCapture} aria-label="Main" className="glide glide-line fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden">
      <span ref={barMark} aria-hidden="true" className="glide-mark border-t-2 border-baize" />
      {PRIMARY_NAV.map((section) => {
        const active = isActivePath(section, pathname);
        return <Link key={section.href} href={section.href} aria-current={active ? "page" : undefined}
          className={`relative flex min-h-15 flex-col items-center justify-center gap-1 text-2xs short:min-h-11 short:flex-row short:gap-2 ${active ? "font-semibold text-baize" : "text-ink-2"}`}>
          <NavIcon name={section.icon} />{section.label}
        </Link>;
      })}
    </nav>
  </>;
}
