"use client";
/** True on a computer-size window (Tailwind's `lg`), where a list and its open item show side by side.
 *  False on the server and in the very first drawing. */
import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 64rem)";

export function useWide(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(QUERY);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
