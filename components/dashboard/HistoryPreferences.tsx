"use client";
import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Toggle from "@/components/ui/Toggle";

type Preferences = { username: string; chessComUsername: string | null; historyProviders: "lichess" | "chesscom" | "both" };
export default function HistoryPreferences() {
  const [value, setValue] = useState<Preferences>({ username: "", chessComUsername: "", historyProviders: "lichess" });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void fetch("/api/account/preferences").then(async (r) => r.ok ? await r.json() as Preferences | null : null).then((v) => { if (v) setValue({ ...v, chessComUsername: v.chessComUsername ?? "" }); }).catch(() => setMessage("Your settings did not load. Refresh to try again.")); }, []);
  async function save() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/account/preferences", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save settings");
      setValue(data); setMessage("Saved. Sync to bring in these games.");
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }
  return <Card as="section" className="p-5">
    <h3 className="font-semibold">Where your games come from</h3>
    <Toggle ariaLabel="Game sources" className="mt-3" value={value.historyProviders} onChange={(historyProviders) => setValue({ ...value, historyProviders })}
      options={[{ value: "lichess", label: "Lichess" }, { value: "chesscom", label: "Chess.com" }, { value: "both", label: "Both" }]} />
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="text-sm">Lichess username<input className="field mt-1.5" value={value.username} onChange={(e) => setValue({ ...value, username: e.target.value })} /></label>
      <label className="text-sm">Chess.com username<input className="field mt-1.5" value={value.chessComUsername ?? ""} onChange={(e) => setValue({ ...value, chessComUsername: e.target.value })} /></label>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <Button type="button" size="md" onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
      {message && <p role="status" className="text-sm text-ink-2">{message}</p>}
    </div>
  </Card>;
}
