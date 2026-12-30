"use client";
/**
 * r2:screens-b. A list with the chosen thing next to it (My Patients, the Inbox). Phone: one of them at a
 * time. Computers (lg): the list stays at the start, up to the sidebar's edge, and scrolls by itself.
 * The list is a layer of its own (sticky): it is lifted over the page while a window or menu opened from it shows.
 */
import type { ReactNode } from "react";
import { DetailFade } from "@/components/transitions";

export function ListDetail({
  open,
  id,
  list,
  wide = false,
  children,
}: {
  /** Something is chosen: the phone shows it instead of the list. */
  open: boolean;
  /** Which one is chosen: another `id` fades in. */
  id: string;
  list: ReactNode;
  /** The list a little wider (the Inbox). */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col lg:-mx-(--sd-page-x) lg:-mt-8 lg:-mb-6 lg:flex-row">
      <div
        className={`sd-list-pane ${open ? "hidden lg:flex" : "flex"} flex-col lg:sticky lg:has-[[role=menu]]:z-40 lg:has-data-menu-layer:z-40 lg:has-[[aria-modal=true]]:z-50 lg:top-0 lg:h-dvh ${wide ? "lg:w-100" : "lg:w-95"} lg:shrink-0 lg:overflow-y-auto lg:border-e-[0.5px] lg:border-separator lg:ps-7 lg:pe-5 lg:pt-7 lg:pb-6`}
      >
        {list}
      </div>
      <DetailFade id={id} className={`${open ? "flex" : "hidden lg:flex"} min-w-0 flex-1 flex-col lg:px-9 lg:pt-7 lg:pb-6`}>{children}</DetailFade>
    </div>
  );
}
