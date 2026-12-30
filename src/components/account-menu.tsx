"use client";
/**
 * The Account menu: a circle with my initials at the end of the phone's header, or my name at the bottom
 * of the computer's sidebar. Tapping it opens a small menu:
 *  - Phone: Account Settings, User Guide, the language switch, Log Out (red).
 *  - Computer: my name and email, Account Settings, Language (opens the two options), Log Out. The User
 *    Guide has a row of its own in the sidebar.
 *  - Log Out asks "Log out of this device?" (Log Out / Cancel). Logging out of all devices is rare
 *    and deliberate, so it lives at the bottom of Account Settings instead.
 *    With changes waiting to send (made offline), it says first that logging out deletes them.
 *  - Account Settings opens its own screen, remembering this page for its "‹ Back".
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button, Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icons";
import { ROW_PRESS } from "@/components/ui/button";
import { MenuItem, MenuLayer } from "@/components/ui/menu";
import { useEscapeToClose } from "@/components/ui/open-list";
import { useOutbox } from "@/components/offline/outbox";
import { accountSettingsRoute, guideRoute } from "@/lib/app-routes";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/types";
import { LanguageOptions } from "@/components/settings/quick-language";
import { clearOutboxOnLogout } from "@/lib/offline/outbox-logout";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { turnOffOnLogout } from "@/lib/push/client";
import { signOut } from "@/server/auth/actions";

const ITEM = `${ROW_PRESS} block w-full px-4 py-2.5 text-start text-body text-ink hover:bg-fill/60`;

export function AccountMenu({
  name,
  email = "",
  initials,
  variant,
  locales = [],
}: {
  /** The app's languages (config i18n.locales), for the quick language switch. */
  locales?: Locale[];
  name: string;
  /** Shown at the top of the computer's menu. */
  email?: string;
  initials: string;
  /** "circle": the phone's header; "sidebar": the computer's sidebar (my name, the menu opens upwards). */
  variant: "circle" | "sidebar";
}) {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [here, setHere] = useState(""); // this page (path + query), read when the menu opens
  const [choosing, setChoosing] = useState(false); // computer: the two languages are shown

  // Close the menu on a tap outside it (MenuLayer catches it; this is for parts above that layer), or on Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const close = () => setOpen(false);
  useEscapeToClose(open, close);
  const askLogOut = () => {
    close();
    setLoggingOut(true);
  };
  const toggle = {
    "aria-label": t.nav.account,
    "aria-haspopup": "menu",
    "aria-expanded": open,
    onClick: () => {
      setHere(window.location.pathname + window.location.search);
      setChoosing(false);
      setOpen((o) => !o);
    },
  } as const;

  return (
    <div ref={box} className="relative">
      {variant === "circle" ? (
        <button
          type="button"
          {...toggle}
          className="sd-press sd-topbar-btn flex h-11 w-11 items-center justify-center rounded-full bg-fill text-subhead font-semibold text-ink"
        >
          <span aria-hidden className="flex">{initials || <Icon name="person" />}</span>
        </button>
      ) : (
        <button
          type="button"
          {...toggle}
          className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start ${open ? "bg-fill" : "hover:bg-fill/60"}`}
        >
          <span aria-hidden className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full bg-fill text-footnote font-semibold text-ink">
            {initials || <Icon name="person" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">{name}</span>
            <span className="block truncate text-caption text-ink-2">{t.nav.account}</span>
          </span>
          <Icon name="upDown" size={16} className="text-ink-3" />
        </button>
      )}
      {open && <MenuLayer onClose={close} />}
      {open && variant === "circle" && (
        <div
          role="menu"
          aria-label={t.nav.account}
          style={{ whiteSpace: "nowrap" }} // one line per item (set here: phones may hold an old cached stylesheet)
          className="absolute end-0 top-full z-40 mt-2 overflow-hidden rounded-[14px] bg-surface py-1 shadow-menu"
        >
          <Link role="menuitem" href={accountSettingsRoute(here)} className={ITEM} onClick={close}>
            {t.nav.accountSettings}
          </Link>
          <Link role="menuitem" href={guideRoute(here)} className={ITEM} onClick={close}>
            {t.nav.userGuide}
          </Link>
          {locales.length > 1 && (
            <>
              <div role="separator" className="mx-4 my-1 border-t-[0.5px] border-separator" />
              <LanguageOptions locales={locales} itemClass={ITEM} onChosen={close} />
              <div role="separator" className="mx-4 my-1 border-t-[0.5px] border-separator" />
            </>
          )}
          <button type="button" role="menuitem" className={`${ITEM} !text-danger`} onClick={askLogOut}>
            {t.nav.logOut}
          </button>
        </div>
      )}
      {open && variant === "sidebar" && (
        <div role="menu" aria-label={t.nav.account} className="absolute inset-x-0 bottom-full z-40 mb-2 overflow-hidden rounded-[14px] bg-surface shadow-menu">
          <div className="border-b-[0.5px] border-separator px-3.5 py-3">
            <p className="truncate text-subhead font-semibold text-ink">{name}</p>
            <p className="flex text-footnote text-ink-2"><span dir="ltr" className="truncate">{email}</span></p>
          </div>
          <MenuItem icon="gear" label={t.nav.accountSettings} href={accountSettingsRoute(here)} onClick={close} />
          {locales.length > 1 && (
            <MenuItem
              icon="globe"
              label={t.settings.language.row}
              value={locale === "he" ? t.settings.language.hebrew : t.settings.language.english}
              expanded={choosing}
              onClick={() => setChoosing((c) => !c)}
            />
          )}
          {choosing && (
            <div className="border-t-[0.5px] border-separator ps-8">
              <LanguageOptions locales={locales} itemClass={ITEM} onChosen={close} />
            </div>
          )}
          <div className="border-t-[0.5px] border-separator">
            <MenuItem icon="logOut" label={t.nav.logOut} danger onClick={askLogOut} />
          </div>
        </div>
      )}
      {/* On the page's body: inside the header or sidebar the tab bar and the glass would get in its way. */}
      {loggingOut && createPortal(<LogOutWindow onClose={() => setLoggingOut(false)} />, document.body)}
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
