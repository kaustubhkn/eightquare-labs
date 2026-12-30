"use client";

import Link from "next/link";
import { useState } from "react";
import Toggle from "@/components/ui/Toggle";
import BlindSpotHeatmap from "@/components/dashboard/BlindSpotHeatmap";
import { heatmapDrilldownHref } from "@/lib/ui/drilldownHref";
import type { PatternsHeatmap } from "@/lib/patterns/getPatternsData";
import type { BiasData, HeatmapTheme } from "@/lib/bias/getBiasData";

const TABS: { id: HeatmapTheme | "phaseSeverity"; label: string }[] = [
  { id: "blunderDensity", label: "Mistakes" },
  { id: "timePressure", label: "Time pressure" },
  { id: "accuracy", label: "Accuracy" },
  { id: "phaseSeverity", label: "By phase" },
];
const PHASES = ["opening", "middlegame", "endgame"] as const;
const SEVERITIES = ["high", "medium", "low"] as const;
const PHASE_LABEL: Record<(typeof PHASES)[number], string> = {
  opening: "Opening",
  middlegame: "Middlegame",
  endgame: "Endgame",
};
const SEVERITY_STYLE = {
  high: { text: "text-flag", color: "var(--flag)" },
  medium: { text: "text-warn", color: "var(--warn)" },
  low: { text: "text-steel", color: "var(--steel)" },
} as const;

function PhaseSeverity({ heatmap }: { heatmap: PatternsHeatmap }) {
  const maxFlags = Math.max(1, ...PHASES.flatMap((phase) => SEVERITIES.map((severity) => heatmap[phase][severity])));
  return <section className="max-w-xl">
    <h2 className="text-lg font-semibold">Mistakes by phase and size</h2>
    <p className="mt-1 text-xs leading-5 text-ink-3">Select a number to see those games.</p>
    <div className="mt-6 grid grid-cols-[minmax(5.5rem,1fr)_repeat(3,minmax(3rem,0.7fr))] gap-2 text-center">
      <div />
      {SEVERITIES.map((severity) => <div key={severity} className={`pb-1 text-2xs ${SEVERITY_STYLE[severity].text}`}>{severity === "high" ? "Big" : severity === "medium" ? "Medium" : "Small"}</div>)}
      {PHASES.map((phase) => <div key={phase} className="contents">
        <div className="flex items-center text-left text-xs text-ink-2">{PHASE_LABEL[phase]}</div>
        {SEVERITIES.map((severity) => {
          const count = heatmap[phase][severity];
          const opacity = count ? 0.12 + (count / maxFlags) * 0.38 : 0.035;
          return <Link key={`${phase}-${severity}`} href={heatmapDrilldownHref(phase, severity)} className="flex aspect-square max-h-20 items-center justify-center rounded-lg border border-line notation text-sm tabular-nums text-ink hover:border-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-baize" style={{ backgroundColor: `color-mix(in oklab, ${SEVERITY_STYLE[severity].color} ${Math.round(opacity * 100)}%, transparent)` }} aria-label={`${PHASE_LABEL[phase]}, ${severity}: ${count} flags. Filter games`} title={`${PHASE_LABEL[phase]} · ${severity}: ${count}`}>{count}</Link>;
        })}
      </div>)}
    </div>
  </section>;
}

export default function BlindSpotsExplorer({ bias, heatmap }: { bias: BiasData; heatmap: PatternsHeatmap }) {
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]["id"]>("blunderDensity");
  const activeTheme = activeTab === "phaseSeverity" ? null : activeTab;

  return <div className="space-y-5">
    <Toggle value={activeTab} options={TABS.map((tab) => ({ value: tab.id, label: tab.label }))} onChange={setActiveTab} ariaLabel="Blind spot views" />
    {activeTheme ? <section>
      <BlindSpotHeatmap key={activeTheme} data={bias} initialTheme={activeTheme} showThemeControls={false} />
    </section> : <div><PhaseSeverity heatmap={heatmap} /></div>}
  </div>;
}
