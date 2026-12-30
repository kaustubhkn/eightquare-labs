"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Slides one marker to whichever child is current. The first placement, and
 * any caused by a resize, happen without motion. Until it has run, CSS marks
 * the current child directly (see `.glide` in globals.css).
 */
export function useGlide<Group extends HTMLElement>(current: string, selector: string): [RefObject<Group | null>, RefObject<HTMLSpanElement | null>] {
  const groupRef = useRef<Group>(null);
  const markRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const group = groupRef.current;
    const mark = markRef.current;
    if (!group || !mark) return;
    const place = (slide: boolean) => {
      const chosen = [...group.querySelectorAll<HTMLElement>(selector)].at(-1);
      const from = group.getBoundingClientRect();
      const to = chosen?.getBoundingClientRect();
      mark.style.transitionDuration = slide && to ? "" : "0s";
      mark.style.opacity = to ? "1" : "0";
      if (!to) return;
      mark.style.width = `${to.width}px`;
      mark.style.height = `${to.height}px`;
      mark.style.translate = `${to.left - from.left - group.clientLeft + group.scrollLeft}px ${to.top - from.top - group.clientTop + group.scrollTop}px`;
    };
    place(group.dataset.glide === "on" && mark.style.opacity === "1");
    group.dataset.glide = "on";
    let first = true;
    const observer = new ResizeObserver(() => { if (!first) place(false); first = false; });
    observer.observe(group);
    return () => observer.disconnect();
  }, [current, selector]);

  return [groupRef, markRef];
}
