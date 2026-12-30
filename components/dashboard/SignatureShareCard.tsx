"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Overlay from "@/components/ui/Overlay";
import Card from "@/components/ui/Card";

interface Props {
  username: string;
  games: number;
  evaluatedGames: number;
  patternCount: number;
  topOpenings: { name: string; eco: string; count: number }[];
  tempo: { phase: string; seconds: number | null }[];
}

export default function SignatureShareCard(props: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" onClick={() => setOpen(true)}>Share</Button>
    {open && <Overlay className="signature-share-overlay" label="Share your signature" onClose={() => setOpen(false)}>
        <Card as="section" variant="muted" className="mx-auto my-4 max-w-2xl bg-sheet p-5 text-ink shadow-lift sm:p-8">
          <div className="mb-5 flex justify-end gap-2 signature-share-controls">
            <Button type="button" onClick={() => window.print()} variant="secondary">Print / save PDF</Button>
            <Button type="button" onClick={() => setOpen(false)}>Close</Button>
          </div>
          <article className="signature-share-card">
            <h2 className="mt-3 text-3xl font-semibold">{props.username}&apos;s Signature</h2>
            <p className="mt-2 text-sm text-ink-2">Built from {props.evaluatedGames} evaluated games in a {props.games}-game archive.</p>
            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <Card className="p-4"><p className="text-xs text-ink-3">Recurring patterns</p><p className="mt-2 text-3xl font-semibold">{props.patternCount}</p></Card>
              <Card className="p-4"><p className="text-xs text-ink-3">Most played opening</p><p className="mt-2 text-lg font-semibold">{props.topOpenings[0]?.name ?? "Not enough data yet"}</p><p className="mt-1 text-xs text-ink-3">{props.topOpenings[0] ? `${props.topOpenings[0].eco} · ${props.topOpenings[0].count} games` : "Sync more games to build your repertoire"}</p></Card>
            </div>
            <Card className="mt-5 p-4">
              <p className="text-xs text-ink-3">Typical time per move</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {props.tempo.map((item) => <div key={item.phase}><p className="text-2xs capitalize text-ink-3">{item.phase}</p><p className="mt-1 text-sm tabular-nums">{item.seconds === null ? "—" : `${item.seconds.toFixed(1)}s`}</p></div>)}
              </div>
            </Card>
            <p className="mt-6 border-t border-line pt-4 text-2xs text-ink-3">A snapshot of your saved Signature data. It changes as more games are evaluated.</p>
          </article>
        </Card>
      </Overlay>}
  </>;
}
