"use client";
/**
 * The Account menu (design pass, 2026-12-29): a circle with my initials at the left of the phone's
 * top row, or my name at the bottom of the computer's sidebar. Tapping it opens a small menu with
 * "Account Settings", "User Guide" (phone only: the sidebar has its own row) and "Log Out" (red).
 *  - Log Out asks "Log out of this device?" (Log Out / Cancel). Logging out of all devices is rare
 *    and deliberate, so it lives at the bottom of Account Settings instead.
 *    With changes waiting to send (made offline), it says first that logging out deletes them.
 *  - Account Settings opens its own screen, remembering this page for its "‹ Back".
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { useOutbox } from "@/components/offline/outbox";
import { accountSettingsRoute, guideRoute } from "@/lib/app-routes";
import { useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/types";
import { LanguageOptions } from "@/components/settings/quick-language";
import { clearOutboxOnLogout } from "@/lib/offline/outbox-logout";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { turnOffOnLogout } from "@/lib/push/client";
import { signOut } from "@/server/auth/actions";

const ITEM = "block w-full px-4 py-2.5 text-start text-body text-ink hover:bg-fill/60";

export function AccountMenu({
  name,
  initials,
  variant,
  locales = [],
}: {
  /** The app's languages (config i18n.locales): the phone's menu has the quick language switch. */
  locales?: Locale[];
  name: string;
  initials: string;
  /** "circle": the phone's top row; "sidebar": the computer's sidebar (name + "Account Settings", menu opens upwards). */
  variant: "circle" | "sidebar";
}) {
  const t = useT();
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
        aria-label={t.nav.account}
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
        className={
          variant === "circle"
            ? "block rounded-full"
            : `flex w-full items-center gap-3 rounded-tile p-2 text-start ${open ? "bg-fill/60" : "hover:bg-fill/60"}`
        }
        // A small shrink while the finger is down. Set here, not with style classes, so a phone with
        // an old cached stylesheet still shows it.
        style={{
          transform: pressed && variant === "circle" ? "scale(0.92)" : "none",
          transition: "transform 80ms",
          WebkitTapHighlightColor: "transparent",
        }}
      >
        <Avatar initials={initials} active={open} />
        {variant === "sidebar" && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-subhead font-semibold text-ink">{name}</span>
            <span className="block truncate text-footnote text-ink-2">{t.nav.accountSettings}</span>
          </span>
        )}
      </button>
      {open && (
        <div
          role="menu"
          aria-label={t.nav.account}
          style={{ whiteSpace: "nowrap" }} // one line per item (set here: phones may hold an old cached stylesheet)
          className={`absolute start-0 z-40 overflow-hidden rounded-card border-[0.5px] border-separator bg-surface py-1 shadow-lg ${
            variant === "circle" ? "top-full mt-2" : "bottom-full mb-2 min-w-full"
          }`}
        >
          <Link role="menuitem" href={accountSettingsRoute(here)} className={ITEM} onClick={() => setOpen(false)}>
            {t.nav.accountSettings}
          </Link>
          {variant === "circle" && (
            <Link role="menuitem" href={guideRoute(here)} className={ITEM} onClick={() => setOpen(false)}>
              {t.nav.userGuide}
            </Link>
          )}
          {variant === "circle" && locales.length > 1 && (
            <>
              <div role="separator" className="mx-4 my-1 border-t-[0.5px] border-separator" />
              <LanguageOptions locales={locales} itemClass={ITEM} onChosen={() => setOpen(false)} />
              <div role="separator" className="mx-4 my-1 border-t-[0.5px] border-separator" />
            </>
          )}
          <button
            type="button"
            role="menuitem"
            className={`${ITEM} !text-danger`}
            onClick={() => {
              setOpen(false);
              setLoggingOut(true);
            }}
          >
            {t.nav.logOut}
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
  const t = useT();
  return (
    <Dialog title={t.nav.logOutHere} hideTitle onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-lg font-semibold">{t.nav.logOutHere}</p>
        {waitingCount > 0 && <p className="text-subhead text-ink-2">{t.offline.logoutLosesChanges(waitingCount)}</p>}
        <div className="flex flex-col gap-2">
          {/* The saved offline copies and the changes waiting to send go first (like names, they don't stay after logout). */}
          <form action={async () => { await turnOffOnLogout(); await clearOutboxOnLogout(); await wipeOfflineData(); await signOut(); }}>
            <Button type="submit" variant="filled" className="w-full">{t.nav.logOut}</Button>
          </form>
          <Button variant="plain" onClick={onClose}>{t.common.cancel}</Button>
        </div>
      </div>
    </Dialog>
  );
}

/** The round grey circle with my initials (a person sign when there is no name yet). */
function Avatar({ initials, active }: { initials: string; active: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-subhead font-semibold text-ink lg:h-9 lg:w-9 ${
        active ? "bg-separator" : "bg-fill"
      }`}
    >
      {initials || (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
          <circle cx="12" cy="9" r="3.5" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      )}
    </span>
  );
}
