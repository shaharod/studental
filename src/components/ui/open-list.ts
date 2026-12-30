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

/** The `ref` of a list that opens inside a window: when it appears, the window scrolls until all of it shows. */
export const scrollToOpened = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });
