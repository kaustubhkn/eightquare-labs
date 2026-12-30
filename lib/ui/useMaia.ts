"use client";

import { useCallback, useRef } from "react";
import { useMaiaWorker } from "@/lib/maia/useMaiaWorker";

/**
 * Maia with its requests in line. The model throws if a second move is asked
 * for while the first is still being worked out, for example during warm-up.
 */
export function useMaia(enabled = true) {
  const { infer: ask, matchPrototype, restart } = useMaiaWorker(enabled);
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const infer = useCallback<typeof ask>((...request) => {
    const answer = last.current.then(() => ask(...request));
    last.current = answer.catch(() => undefined);
    return answer;
  }, [ask]);
  return { infer, matchPrototype, restart };
}
