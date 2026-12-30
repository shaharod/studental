"use client";
/** Shared by everything that opens a menu or a list: MenuButton, PickRow and the Patient row. */
import { useEffect, useEffectEvent } from "react";

/**
 * While `open`, Escape closes only this menu or list, not the window it is in: this listener is first in
 * line ("capture") and nobody after it gets the key.
 */
export function useEscapeToClose(open: boolean, close: () => void) {
  const onEscape = useEffectEvent(close);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onEscape();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);
}

/**
 * The `ref` of a list that opens inside a window: when it appears, the window scrolls until all of it shows.
 * Again when something in the window changes height meanwhile (a line from the server that appears above
 * would push the list's end out of view), until the person scrolls: then the window is left where they put it.
 */
export function scrollToOpened(list: HTMLElement | null) {
  if (!list) return;
  const show = () => list.scrollIntoView({ block: "nearest" });
  show();
  const heights = new ResizeObserver(show);
  // Every group of the window: the boxes next to the list's own, at each level up to the part that scrolls.
  for (let el: HTMLElement | null = list; el; el = el.parentElement) {
    const box: HTMLElement | null = el.parentElement;
    if (!box || el.getAttribute("role") === "dialog" || /auto|scroll/.test(getComputedStyle(el).overflowY)) break;
    for (const part of box.children) heights.observe(part);
  }
  const stop = () => heights.disconnect();
  const scrolls = ["wheel", "touchmove"] as const;
  for (const e of scrolls) document.addEventListener(e, stop, { passive: true });
  return () => {
    stop();
    for (const e of scrolls) document.removeEventListener(e, stop);
  };
}
