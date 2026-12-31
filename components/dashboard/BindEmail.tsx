"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";

export default function BindEmail() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/account/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save that address.");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
      setBusy(false);
    }
  }

  return <form onSubmit={(event) => void save(event)} className="py-3">
    <label htmlFor="account-email" className="block font-medium">Email</label>
    <span className="text-ink-2">A second way to sign in.</span>
    <span className="mt-2 flex max-w-md flex-wrap gap-2">
      <input id="account-email" type="email" required autoComplete="email" className="field min-w-0 flex-1 basis-48" value={email} onChange={(event) => setEmail(event.target.value)} />
      <Button type="submit" size="md" className="min-h-11" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
    </span>
    {error && <span role="alert" className="mt-2 block text-warn">{error}</span>}
  </form>;
}
