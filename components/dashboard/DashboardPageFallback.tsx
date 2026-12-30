"use client";

import { useHold } from "@/lib/ui/useHold";

export default function DashboardPageFallback() {
  useHold();
  return (
    <div aria-busy="true" className="late space-y-8" role="status">
      <div className="h-9 w-64 max-w-full rounded-md bg-ink/10" />
      <div className="grid gap-6 wide:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="board-fit aspect-square rounded-lg bg-ink/[0.06]" />
        <div className="space-y-3">
          {["w-3/4", "w-full", "w-5/6", "w-2/3"].map((width) => <div key={width} className={`h-4 rounded ${width} bg-ink/[0.06]`} />)}
        </div>
      </div>
      <span className="sr-only">Loading</span>
    </div>
  );
}
