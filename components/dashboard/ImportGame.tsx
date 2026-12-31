"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Disclosure from "@/components/ui/Disclosure";
import Toggle from "@/components/ui/Toggle";

export default function ImportGame() {
  const router = useRouter();
  const [pgn, setPgn] = useState("");
  const [playerColor, setPlayerColor] = useState<"white" | "black">("white");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);

  async function add() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/games/import-pgn", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pgn, playerColor }) });
      const result = await response.json().catch(() => ({})) as { duplicate?: boolean; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not add that game.");
      setMessage({ text: result.duplicate ? "You already have this game." : "Added to your games.", failed: false });
      setPgn("");
      router.refresh();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : String(error), failed: true });
    } finally {
      setBusy(false);
    }
  }

  return <Disclosure title="Add a single game">
    <p className="text-sm text-ink-2">Paste the PGN of one finished game, from any site or board.</p>
    <div className="mt-4 max-w-2xl space-y-4">
      <Toggle ariaLabel="You played" value={playerColor} onChange={setPlayerColor} options={[{ value: "white", label: "I had white" }, { value: "black", label: "I had black" }]} />
      <label className="block text-sm">PGN<textarea className="field notation mt-1.5 min-h-40 resize-y py-2.5" rows={6} value={pgn} onChange={(event) => setPgn(event.target.value)} spellCheck={false} /></label>
      <Button size="md" disabled={busy || !pgn.trim()} onClick={() => void add()}>{busy ? "Adding…" : "Add game"}</Button>
      {message && <p role={message.failed ? "alert" : "status"} className={`text-sm ${message.failed ? "text-warn" : "text-ink-2"}`}>{message.text}</p>}
    </div>
  </Disclosure>;
}
