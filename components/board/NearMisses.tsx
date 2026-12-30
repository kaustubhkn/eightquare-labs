"use client";

import { useState } from "react";
import Link from "next/link";
import type { NearMissItem } from "@/lib/ghost/getNearMisses";
import Toggle from "@/components/ui/Toggle";
import Card from "@/components/ui/Card";

export default function NearMisses({ items }: { items: NearMissItem[] }) {
  const [mode, setMode] = useState<"flipped" | "chance">("flipped");
  const visible = items.filter((item) => item.mode === mode);
  return <section className="mt-8 border-t border-line pt-6">
    <h2 className="text-lg font-semibold">Close calls</h2>
    <p className="mt-1 max-w-2xl text-xs leading-5 text-ink-3">Losses and draws where the engine had you ahead at some point.</p>
    <div className="mt-4"><Toggle value={mode} options={[{ value: "flipped", label: "Threw away a lead" }, { value: "chance", label: "Was a pawn ahead" }]} onChange={setMode} ariaLabel="Near miss filter" /></div>
    {visible.length ? <ul className="mt-3 divide-y divide-line border-y border-line">
      {visible.slice(0, 8).map((item) => <li key={`${item.gameId}:${item.ply}:${item.mode}`}>
        <Link href={`/dashboard/games/${encodeURIComponent(item.gameId)}?ply=${item.ply}`} className="grid min-h-12 grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3 py-2 text-sm hover:bg-ink/[0.03]">
          <span className="notation">{item.san}</span>
          <span className="min-w-0 truncate">{item.result === "loss" ? "Lost to" : "Drew with"} {item.opponentUsername}<span className="ml-2 text-ink-3">{item.openingName ?? ""}</span></span>
          <span className="text-right text-ink-2">{item.mode === "flipped" ? `${(item.cp / 100).toFixed(1)} pawns lost` : `+${(item.cp / 100).toFixed(1)}`}</span>
        </Link>
      </li>)}
    </ul> : <Card variant="dashed" className="mt-4 text-xs text-ink-3">None in your recent games.</Card>}
  </section>;
}
