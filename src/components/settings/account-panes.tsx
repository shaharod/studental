"use client";
/**
 * Account Settings' layout (redesign 2). Phone: the list, or the chosen screen on its own. Computers: the
 * list stays at the start and the chosen screen opens next to it (at /account: the first one, Partners).
 * A window opened from the list covers the screen too: the list (sticky, so a layer of its own) is lifted meanwhile.
 */
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { DetailFade } from "@/components/transitions";
import { APP_ROUTES } from "@/lib/app-routes";

export function AccountPanes({ list, children }: { list: ReactNode; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const atList = path === APP_ROUTES.account;
  // The list is part of the layout, which Next doesn't load again when moving between the screens: after
  // leaving one of them (a partner joined, a device was removed…) its names and counts are asked for again.
  const last = useRef(path);
  useEffect(() => {
    const before = last.current;
    last.current = path;
    if (before !== path && before !== APP_ROUTES.account && navigator.onLine) router.refresh();
  }, [path, router]);

  return (
    <div className="flex flex-1 flex-col lg:-mx-(--sd-page-x) lg:-mt-8 lg:-mb-6 lg:flex-row">
      <div
        className={`sd-list-pane ${atList ? "flex" : "hidden lg:flex"} flex-col lg:sticky lg:has-[[aria-modal=true]]:z-50 lg:top-0 lg:h-dvh lg:w-95 lg:shrink-0 lg:overflow-y-auto lg:[--text-body:1rem] lg:[--text-headline:0.9375rem] lg:border-e-[0.5px] lg:border-separator lg:ps-7 lg:pe-5 lg:pt-7 lg:pb-6`}
      >
        {list}
      </div>
      <DetailFade id={path} className={`${atList ? "hidden lg:flex" : "flex"} min-w-0 flex-1 flex-col lg:px-9 lg:pt-7 lg:pb-6 lg:[&>.sd-column]:mx-0 lg:[&>.sd-column]:max-w-132`}>
        {children}
      </DetailFade>
    </div>
  );
}
