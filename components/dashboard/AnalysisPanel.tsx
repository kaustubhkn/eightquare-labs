"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import type { AnalysisProgress } from "@/lib/ui/analyseGames";

export default function AnalysisPanel({ userId, waiting }: { userId: string; waiting: number }) {
  const router = useRouter();
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [state, setState] = useState<"idle" | "running" | "stopping">("idle");
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef<AbortController | null>(null);

  useEffect(() => () => stopRef.current?.abort(), []);

  async function analyse() {
    const controller = new AbortController();
    stopRef.current = controller;
    setState("running");
    setError(null);
    setProgress(null);
    try {
      const { analyseSavedGames } = await import("@/lib/ui/analyseGames");
      const result = await analyseSavedGames(userId, { signal: controller.signal, onProgress: setProgress });
      if (result.done > 0) router.refresh();
    } catch (analysisError) {
      setError(analysisError instanceof Error ? analysisError.message : String(analysisError));
    } finally {
      setState("idle");
    }
  }

  const finished = progress ? progress.done + progress.failed : 0;
  const running = state !== "idle";
  return <Card className="p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm" role="status">
        {running
          ? progress?.opponentUsername ? `Game ${finished + 1} of ${progress.total}, against ${progress.opponentUsername}` : "Getting the engine ready…"
          : waiting > 0 ? `${waiting} ${waiting === 1 ? "game" : "games"} not analysed yet` : "Every saved game is analysed"}
      </p>
      {running
        ? <Button size="md" disabled={state === "stopping"} onClick={() => { setState("stopping"); stopRef.current?.abort(); }}>{state === "stopping" ? "Finishing this game…" : "Stop"}</Button>
        : waiting > 0 && <Button size="md" onClick={() => void analyse()}>Analyse games</Button>}
    </div>
    {running && progress && <div className="mt-4 h-2 overflow-hidden rounded-sm bg-ink/10" role="progressbar" aria-label="Games analysed" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={finished}>
      <div className="h-full origin-left bg-baize transition-transform duration-300 ease-out" style={{ transform: `scaleX(${progress.total ? finished / progress.total : 0})` }} />
    </div>}
    {running && <p className="mt-3 text-xs text-ink-3">This runs on your device. Keep this page open; what is finished is saved as it goes.</p>}
    {!running && progress && progress.failed > 0 && <p className="mt-3 text-sm text-warn">{progress.failed} {progress.failed === 1 ? "game" : "games"} could not be analysed. You can try again.</p>}
    {error && <p role="alert" className="mt-3 text-sm text-warn">{error}</p>}
  </Card>;
}
