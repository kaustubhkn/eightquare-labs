"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { runSyncBatches } from "@/lib/clientSync";

export interface LinkedAccount { provider: string; username: string; isVerified: boolean }

const PROFILE_SETTINGS = "https://www.chess.com/settings/profile?section=details";
const NAMES = { lichess: "Lichess", chesscom: "Chess.com" } as const;

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  const body = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? fallback);
  return body;
}

export default function ChessAccounts({ accounts }: { accounts: LinkedAccount[] }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [unlinking, setUnlinking] = useState<keyof typeof NAMES | null>(null);
  const lichess = accounts.find((account) => account.provider === "lichess" && account.isVerified);
  const chesscom = accounts.find((account) => account.provider === "chesscom" && account.isVerified);

  async function unlink(provider: keyof typeof NAMES) {
    setMessage(null);
    try {
      await readJson(await fetch(`/api/account/chess-accounts?provider=${provider}`, { method: "DELETE" }), "Could not unlink that account.");
      setMessage(`${NAMES[provider]} is unlinked. The games you already have stay.`);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setUnlinking(null);
    }
  }

  async function importHistory() {
    setMessage("Linked. Bringing in your games…");
    router.refresh();
    try {
      const { synced, complete } = await runSyncBatches(5);
      setMessage(`${synced} ${synced === 1 ? "game" : "games"} added.${complete ? "" : " There are more: sync again to continue."}`);
      router.refresh();
    } catch {
      setMessage("Linked, but the games did not arrive. Try syncing again.");
    }
  }

  const row = (provider: keyof typeof NAMES, account: LinkedAccount | undefined, action: React.ReactNode) => <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
    <span><span className="block font-medium">{NAMES[provider]}</span><span className="text-ink-2">{account ? account.username : "Not linked"}</span></span>
    {!account ? action : unlinking === provider
      ? <span className="flex gap-2"><Button variant="destructive" onClick={() => void unlink(provider)}>Unlink</Button><Button variant="ghost" onClick={() => setUnlinking(null)}>Keep it</Button></span>
      : <Button variant="ghost" onClick={() => setUnlinking(provider)}>Unlink…</Button>}
  </div>;

  return <Card as="section" className="p-5">
    <h3 className="font-semibold">Linked chess accounts</h3>
    <div className="mt-2 divide-y divide-line text-sm">
      {row("lichess", lichess, <Button size="md" onClick={() => void signIn("lichess", { callbackUrl: "/dashboard/account?bound=lichess" })}>Link Lichess</Button>)}
      {row("chesscom", chesscom, null)}
    </div>
    {!chesscom && <LinkChessCom onLinked={() => void importHistory()} />}
    {message && <p role="status" className="mt-3 text-sm text-ink-2">{message}</p>}
  </Card>;
}

/** Chess.com has no sign-in for other sites, so owners prove it by putting a code on their profile. */
function LinkChessCom({ onLinked }: { onLinked: () => void }) {
  const [username, setUsername] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const linked = useRef(false);

  function finish() {
    if (linked.current) return;
    linked.current = true;
    onLinked();
  }

  async function check(quiet: boolean) {
    if (!quiet) { setBusy(true); setError(null); }
    try {
      await readJson(await fetch("/api/chesscom/verify", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username }),
      }), "The code is not on your profile yet.");
      finish();
    } catch (checkError) {
      if (!quiet) setError(checkError instanceof Error ? checkError.message : String(checkError));
    } finally {
      if (!quiet) setBusy(false);
    }
  }

  const checkRef = useRef(check);
  useEffect(() => { checkRef.current = check; });
  // Notice the code by itself once it is saved, while this page is in view.
  useEffect(() => {
    if (!code) return;
    const timer = setInterval(() => { if (document.visibilityState === "visible" && !linked.current) void checkRef.current(true); }, 6000);
    return () => clearInterval(timer);
  }, [code]);

  async function getCode(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await readJson<{ bound?: boolean; code?: string }>(await fetch(`/api/chesscom/verify?${new URLSearchParams({ username: username.trim() })}`), "Could not find that account.");
      if (result.bound) finish();
      else setCode(result.code ?? null);
    } catch (codeError) {
      setError(codeError instanceof Error ? codeError.message : String(codeError));
    } finally {
      setBusy(false);
    }
  }

  return <div className="border-t border-line pt-4 text-sm">
    {!code ? <form onSubmit={(event) => void getCode(event)} className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1 basis-48">Chess.com username<input className="field mt-1.5" value={username} onChange={(event) => setUsername(event.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
      <Button type="submit" size="md" className="min-h-11" disabled={busy || !username.trim()}>{busy ? "Checking…" : "Link Chess.com"}</Button>
    </form> : <div className="appear">
      <p>Show it is your account: put this code in the <strong className="font-semibold">Location</strong> box of your Chess.com profile and save.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="notation rounded-md bg-ink/[0.07] px-3 py-2 text-base font-semibold">{code}</code>
        <Button size="md" onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(true), () => setError("Copy the code by hand."))}>{copied ? "Copied" : "Copy"}</Button>
        <a href={PROFILE_SETTINGS} target="_blank" rel="noreferrer" className="py-1.5 text-baize underline underline-offset-4">Open your Chess.com profile</a>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="primary" size="md" disabled={busy} onClick={() => void check(false)}>{busy ? "Checking…" : "I have saved it"}</Button>
        <Button variant="ghost" size="md" onClick={() => { setCode(null); setCopied(false); setError(null); }}>Use another name</Button>
      </div>
      <p className="mt-3 text-xs text-ink-3">You can remove the code once the account is linked.</p>
    </div>}
    {error && <p role="alert" className="mt-3 text-warn">{error}</p>}
  </div>;
}
