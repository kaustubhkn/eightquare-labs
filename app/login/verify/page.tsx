"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Button from "@/components/ui/Button";
import Wordmark from "@/components/ui/Wordmark";

export default function VerifyEmailPage() {
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6">
    <Wordmark />
    <Suspense fallback={<p>Signing you in…</p>}><Verify /></Suspense>
  </main>;
}

function Verify() {
  const token = useSearchParams().get("token");
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    // The link works once, so it must not be spent twice.
    if (!token || started.current) return;
    started.current = true;
    void signIn("email", { token, redirect: false }).then((result) => {
      if (result?.ok && !result.error) router.replace("/dashboard/home");
      else setFailed(true);
    }).catch(() => setFailed(true));
  }, [router, token]);

  if (token && !failed) return <p role="status">Signing you in…</p>;
  return <div>
    <h1 className="title">This link no longer works</h1>
    <p className="mt-3 text-ink-2">Sign-in links work once and expire after 15 minutes.</p>
    <Button href="/login" variant="primary" size="md" className="mt-6">Get a new link</Button>
  </div>;
}
