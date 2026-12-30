"use client";
/**
 * The Inbox's "⋯" (More) button and its small menu (M2-H): Archive, Mark as Unread, Delete (red).
 * On every list row with a mouse or keyboard (touch: swipe the row, message-row.tsx). The menu is fixed to the screen
 * (a scrolling box never cuts it off), under the button or above it when there isn't room below.
 * Tapping outside or Escape closes it. Items need internet.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { ArchiveIcon, MarkUnreadIcon, MoreIcon, TrashIcon } from "@/components/ui/icons";
import type { MenuAction } from "@/lib/inbox/view";
import { useT } from "@/lib/i18n/client";
import { en as inboxEn } from "@/lib/i18n/messages/inbox";

const iconBtn = "sd-press flex h-9 w-9 items-center justify-center rounded-full disabled:opacity-40";
const GREY = "text-ink-2";
const MENU_EN = inboxEn.menu;

/** The menu's items for these actions (from menuActions), with their words and icons. */
export function menuItems(actions: MenuAction[], words: { archive: string; unread: string; delete: string } = MENU_EN): MenuItem[] {
  const all: Record<MenuAction, MenuItem> = {
    archive: { action: "archive", label: words.archive, icon: <ArchiveIcon /> },
    unread: { action: "unread", label: words.unread, icon: <MarkUnreadIcon /> },
    delete: { action: "delete", label: words.delete, icon: <TrashIcon />, danger: true },
  };
  return actions.map((a) => all[a]);
}

export type MenuItem = { action: MenuAction; label: string; icon?: React.ReactNode; danger?: boolean };

/** The "⋯" button and its small menu. Tapping outside or Escape closes it (Escape doesn't close the
 *  Inbox while the menu is open). Items need internet. */
export function MoreMenu({ items, disabled, onChoose, className = "" }: { items: MenuItem[]; disabled: boolean; onChoose: (a: MenuAction) => void; className?: string }) {
  const { guard } = useNeedsInternet();
  const t = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  // Where the menu sits on the screen: fixed, so the sheet's own scrolling box never cuts it off.
  // Under the button, or above it when there isn't room below. Set on the element before it is
  // painted (it starts hidden).
  useLayoutEffect(() => {
    const m = menu.current;
    const b = button.current?.getBoundingClientRect();
    if (!open || !m || !b) return;
    const GAP = 4;
    const EDGE = 8;
    const below = b.bottom + GAP;
    const top = below + m.offsetHeight <= window.innerHeight - EDGE ? below : Math.max(EDGE, b.top - GAP - m.offsetHeight);
    m.style.top = `${top}px`;
    // Lined up with the button's end edge: its right side, or its left side in a right-to-left page.
    const end = getComputedStyle(m).direction === "rtl" ? b.left : window.innerWidth - b.right;
    m.style.insetInlineEnd = `${Math.max(EDGE, end)}px`;
    m.style.visibility = "visible";
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // A tap outside only closes the menu: its click doesn't also reach what is under it (e.g. the
    // dark background, which would close the whole Inbox). One-shot, set up here because closing the
    // menu removes this effect before that click arrives.
    const onDown = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      const swallow = (c: MouseEvent) => {
        c.stopPropagation();
        c.preventDefault();
      };
      document.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 600);
      setOpen(false);
    };
    // Capture: before the Dialog's own Escape listener, which would close the whole Inbox.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOpen(false);
      button.current?.focus();
    };
    // The menu is fixed to the screen: if the sheet scrolls or the window changes size, close it.
    const onMove = (e: Event) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    // The first item gets the focus (keyboard users can go on with Tab).
    box.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not(:disabled)")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open]);

  return (
    <div ref={box} className={className}>
      <button
        ref={button}
        type="button"
        aria-label={t.inbox.menu.more}
        title={t.inbox.menu.more}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`${iconBtn} text-ink`}
      >
        <MoreIcon />
      </button>
      {open && (
        <div
          ref={menu}
          role="menu"
          aria-label={t.inbox.menu.more}
          style={{ top: 0, insetInlineEnd: 0, visibility: "hidden" }}
          className="fixed z-[60] flex min-w-52 flex-col overflow-hidden rounded-card border-[0.5px] border-separator bg-surface py-1 text-ink shadow-xl"
        >
          {items.map((it) => (
            <button
              key={it.action}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onChoose(it.action);
              }}
              className={`flex items-center gap-3 min-h-11 px-4 text-start text-body hover:bg-surface-2 active:bg-fill disabled:opacity-40 ${
                it.danger ? "text-danger" : ""
              }`}
              {...guard(it.label)}
            >
              <span aria-hidden className={`flex w-5 justify-center ${it.danger ? "" : GREY}`}>
                {it.icon}
              </span>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
