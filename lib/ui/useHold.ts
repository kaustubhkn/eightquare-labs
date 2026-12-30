"use client";

import { use } from "react";

const PATIENCE_MS = 450;
// Before the app is running there is nothing on screen to hold.
let hold: Promise<void> | null = null;
let holding = false;

/** Every navigation gets a fresh wait. Returns the clean-up. */
export function watchNavigation(): () => void {
  const restart = () => { hold = null; };
  holding = true;
  document.addEventListener("click", restart, true);
  window.addEventListener("popstate", restart, true);
  return () => {
    holding = false;
    document.removeEventListener("click", restart, true);
    window.removeEventListener("popstate", restart, true);
  };
}

/**
 * Used by loading frames. While a page is on its way, the one already on
 * screen stays put; the frame shows only if the wait passes PATIENCE_MS. A
 * frame that suspends hands the wait to the boundary above it, which already
 * has content to keep showing. When the page is quick, no frame appears.
 */
export function useHold() {
  if (typeof window === "undefined" || !holding) return;
  hold ??= new Promise((resolve) => setTimeout(resolve, PATIENCE_MS));
  use(hold);
}
