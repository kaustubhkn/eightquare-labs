"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import Toggle from "@/components/ui/Toggle";
import { SOURCE_COOKIE, type SourceFilter as Source } from "@/lib/dashboard/sourceFilter";

/** Pages about one game, the account or saved results: the choice changes nothing there. */
const NOT_FILTERED = /^\/dashboard\/(account|games\/.|signature\/style-match)/;

/** Shown only when both sites are linked. The choice is a cookie, so every page and API reads the same one. */
export default function SourceFilter({ initial }: { initial: Source }) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(initial);
  const [, startTransition] = useTransition();
  if (NOT_FILTERED.test(pathname)) return null;
  return <Toggle ariaLabel="Games from" className="mb-6" value={value} onChange={(next) => {
    setValue(next);
    document.cookie = `${SOURCE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.refresh());
  }} options={[{ value: "all", label: "All games" }, { value: "lichess", label: "Lichess" }, { value: "chesscom", label: "Chess.com" }]} />;
}
