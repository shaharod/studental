"use client";
/**
 * The page under the tabs. When the tab changes, the old page slides out and the new one slides in,
 * in the direction the tab link asked for (AppNav). Anything else (a page under the same tab,
 * a refresh after saving, a link without a direction) changes the page without moving it.
 */
import { ViewTransition, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { TAB_SLIDE, tabIndex } from "@/components/app-nav";

const SLIDES = { [TAB_SLIDE.forward]: TAB_SLIDE.forward, [TAB_SLIDE.back]: TAB_SLIDE.back, default: "none" };

export function TabSlide({ children }: { children: ReactNode }) {
  const tab = tabIndex(usePathname());
  return (
    // A new key per tab: React sees the old page leave and the new one arrive.
    <ViewTransition key={tab} enter={SLIDES} exit={SLIDES} default="none">
      <div className="flex flex-1 flex-col">{children}</div>
    </ViewTransition>
  );
}
