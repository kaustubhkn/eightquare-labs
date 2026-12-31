"use client";

import { useState } from "react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import Toggle from "@/components/ui/Toggle";
import EntryScreen from "@/components/board/EntryScreen";

type Provider = "lichess" | "chesscom" | "both";

export default function UsernameForm({ onSubmit }: {
  onSubmit: (username: string, chessUsername: string, providers: Provider) => void;
}) {
  const [value, setValue] = useState("");
  const [chessValue, setChessValue] = useState("");
  const [provider, setProvider] = useState<Provider>("lichess");
  const needsLichess = provider !== "chesscom";
  const needsChessCom = provider !== "lichess";
  const ready = (!needsLichess || Boolean(value.trim())) && (!needsChessCom || Boolean(chessValue.trim()));

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (ready) onSubmit(value.trim(), chessValue.trim(), provider);
  }

  return (
    <EntryScreen>
      <form onSubmit={handleSubmit} className="mt-8 max-w-sm space-y-4">
        <Toggle ariaLabel="Where you play" value={provider} onChange={setProvider} className="w-full [&>button]:flex-1"
          options={[{ value: "lichess", label: "Lichess" }, { value: "chesscom", label: "Chess.com" }, { value: "both", label: "Both" }]} />
        {needsLichess && <UsernameField id="lichess-username" label="Lichess username" value={value} onChange={setValue} />}
        {needsChessCom && <UsernameField id="chesscom-username" label="Chess.com username" value={chessValue} onChange={setChessValue} />}
        <Button type="submit" variant="primary" size="md" className="w-full" disabled={!ready} disabledCursor="default">Review my games</Button>
      </form>
      <p className="mt-6 max-w-sm text-sm text-ink-2">
        To save your progress, <Link href="/login" className="font-medium text-baize underline underline-offset-4">sign in</Link>. You can also <Link href="/pgn" className="font-medium text-baize underline underline-offset-4">paste one game</Link>.
      </p>
    </EntryScreen>
  );
}

function UsernameField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  return <div>
    <label htmlFor={id} className="text-sm font-medium">{label}</label>
    <input id={id} value={value} onChange={(event) => onChange(event.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
      className="field mt-1.5" />
  </div>;
}
