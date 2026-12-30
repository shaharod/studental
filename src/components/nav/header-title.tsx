"use client";
/**
 * The phone header's title when a page knows it better than the path does: the Calendar shows the month
 * on the screen, which changes while swiping. `useHeaderTitle` sets it while that page is open;
 * the header (nav/top-row.tsx) reads it. Until it is set the header has a sensible title of its own.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/** `light`: a second part in thin letters ("December" + "2026"). */
export type HeaderTitle = { text: string; light?: string };

const Current = createContext<HeaderTitle | null>(null);
const Change = createContext<(title: HeaderTitle | null) => void>(() => {});

export function HeaderTitleProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState<HeaderTitle | null>(null);
  return (
    <Change.Provider value={setTitle}>
      <Current.Provider value={title}>{children}</Current.Provider>
    </Change.Provider>
  );
}

export function useHeaderTitle(text: string, light?: string): void {
  const change = useContext(Change);
  useEffect(() => {
    change({ text, light });
    return () => change(null);
  }, [change, text, light]);
}

export const useCurrentHeaderTitle = () => useContext(Current);
