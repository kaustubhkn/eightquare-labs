"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import Button from "@/components/ui/Button";

const HOME = "/dashboard/home";

export default function SignInOptions({ google, email }: { google: boolean; email: boolean }) {
  return <div className="mt-8 max-w-sm">
    <div className="flex flex-col gap-2">
      <Button variant="primary" size="md" className="min-h-11" onClick={() => void signIn("lichess", { callbackUrl: HOME })}>Sign in with Lichess</Button>
      {google && <Button size="md" className="min-h-11" onClick={() => void signIn("google", { callbackUrl: HOME })}>Continue with Google</Button>}
    </div>
    {email && <EmailLink />}
    <p className="mt-6 text-sm text-ink-2">
      Just looking? <Link href="/" className="font-medium text-baize underline underline-offset-4">Try it with a username</Link> or <Link href="/pgn" className="font-medium text-baize underline underline-offset-4">paste one game</Link>.
    </p>
  </div>;
}

function EmailLink() {
  const [address, setAddress] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setState("sending");
    setError(null);
    try {
      const response = await fetch("/api/auth/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: address.trim() }) });
      const result = await response.json().catch(() => ({})) as { error?: string; devLink?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not send the link.");
      setDevLink(result.devLink ?? null);
      setState("sent");
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : String(sendError));
      setState("idle");
    }
  }

  if (state === "sent") return <div role="status" className="appear mt-6 text-sm">
    <p>We sent a sign-in link to <strong className="font-semibold">{address.trim()}</strong>. It works once, for 15 minutes.</p>
    {devLink && <p className="mt-2"><a href={devLink} className="text-baize underline underline-offset-4">Open the link (development only)</a></p>}
    <Button className="mt-3" onClick={() => setState("idle")}>Use another address</Button>
  </div>;

  return <form onSubmit={(event) => void send(event)} className="mt-6">
    <label htmlFor="sign-in-email" className="text-sm font-medium">Or get a link by email</label>
    <div className="mt-1.5 flex gap-2">
      <input id="sign-in-email" type="email" required autoComplete="email" className="field min-w-0 flex-1" value={address} onChange={(event) => setAddress(event.target.value)} />
      <Button type="submit" size="md" className="min-h-11" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send link"}</Button>
    </div>
    {error && <p role="alert" className="mt-2 text-sm text-warn">{error}</p>}
  </form>;
}
