import type { ReactNode } from "react";

/** Detail most visits do not need: a heading that opens in place. */
export default function Disclosure({ title, className, children }: { title: ReactNode; className?: string; children: ReactNode }) {
  return <details className={["disclosure border-y border-line", className].filter(Boolean).join(" ")}>
    <summary className="flex min-h-14 list-none items-center justify-between gap-4 text-base font-semibold [&::-webkit-details-marker]:hidden">
      {title}
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-5 shrink-0 text-ink-3"><path d="m5 8 5 5 5-5" /></svg>
    </summary>
    <div className="pb-7 pt-1">{children}</div>
  </details>;
}
