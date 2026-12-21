"use client";
/**
 * The Account menu: a person in a circle, before the greeting. Tapping it opens a small menu
 * under it with "Account Settings" and "Log Out" (red).
 *  - Log Out asks "Log out of this device?" (Log Out / Cancel). Logging out of all devices is rare
 *    and deliberate, so it lives at the bottom of Account Settings instead.
 *    With changes waiting to send (made offline), it says first that logging out deletes them.
 *  - Account Settings opens its own screen, remembering this page for its "‹ Back".
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { useOutbox } from "@/components/offline/outbox";
import { accountSettingsRoute } from "@/lib/app-routes";
import { logoutLosesChanges } from "@/lib/form-messages";
import { clearOutboxOnLogout } from "@/lib/offline/outbox-logout";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { turnOffOnLogout } from "@/lib/push/client";
import { signOut } from "@/server/auth/actions";

const ITEM = "block w-full px-4 py-2.5 text-start text-[15px] hover:bg-zinc-100 dark:hover:bg-zinc-800";

export function AccountMenu() {
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [here, setHere] = useState(""); // this page (path + query), read when the menu opens
  const [pressed, setPressed] = useState(false); // finger (or mouse button) is down on the icon

  // Close the menu on a tap outside it, or on Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label="Account"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setHere(window.location.pathname + window.location.search);
          setOpen((o) => !o);
        }}
        onPointerDown={() => setPressed(true)}
        onPointerUp={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
        className="block rounded-full"
        // Looks pressed, without a frame: a soft shade behind the icon while the menu is open,
        // and a small shrink while the finger is down. Set here, not with style classes, so a phone
        // with an old cached stylesheet still shows it.
        style={{
          color: "var(--foreground)", // black like the greeting
          padding: 4,
          margin: -4,
          background: open || pressed ? "color-mix(in srgb, var(--foreground) 10%, transparent)" : "transparent",
          transform: pressed ? "scale(0.92)" : "none",
          transition: "transform 80ms, background-color 120ms",
          WebkitTapHighlightColor: "transparent",
        }}
      >
        <PersonIcon />
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Account"
          style={{ whiteSpace: "nowrap" }} // one line per item (set here: phones may hold an old cached stylesheet)
          className="absolute start-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
        >
          <Link role="menuitem" href={accountSettingsRoute(here)} className={ITEM} onClick={() => setOpen(false)}>
            Account Settings
          </Link>
          <button
            type="button"
            role="menuitem"
            className={`${ITEM} text-red-700 dark:text-red-300`}
            onClick={() => {
              setOpen(false);
              setLoggingOut(true);
            }}
          >
            Log Out
          </button>
        </div>
      )}
      {loggingOut && <LogOutWindow onClose={() => setLoggingOut(false)} />}
    </div>
  );
}

/** The Log Out window: one question, Log Out or Cancel. (All devices: at the bottom of Account Settings.) */
function LogOutWindow({ onClose }: { onClose: () => void }) {
  const { waitingCount } = useOutbox();
  return (
    <Dialog title="Log out of this device?" hideTitle onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-lg font-semibold">Log out of this device?</p>
        {waitingCount > 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{logoutLosesChanges(waitingCount)}</p>}
        <div className="flex flex-col gap-2">
          {/* The saved offline copies and the changes waiting to send go first (like names, they don't stay after logout). */}
          <form action={async () => { await turnOffOnLogout(); await clearOutboxOnLogout(); await wipeOfflineData(); await signOut(); }}>
            <Button type="submit" variant="primary" className="w-full">Log Out</Button>
          </form>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Dialog>
  );
}

/** A person in a circle, drawn with lines in the text color. */
function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth={1.1} strokeLinecap="round">
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="10" r="3.25" />
        <path d="M5.6 18.7a7.5 7.5 0 0 1 12.8 0" />
      </g>
    </svg>
  );
}
