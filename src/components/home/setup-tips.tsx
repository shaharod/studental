"use client";
/**
 * Home, "Finish Setting Up": the setup steps still to do, each a tip with a × that hides it for good
 * (which ones show, and "2 of 5 done": lib/home/setup-tips.ts). The section goes when no tip is left.
 * Installing and notifications belong to this device; the others to the account.
 * Phone: rows of one card. Computer: a small card each, side by side.
 *  - Install the App: the install steps (or Chrome's own install window).
 *  - Add a Second Device: how to; × = "never again" on the account (Start Over brings it back).
 *  - Turn On Notifications: asks right away; where that can't work, one line says why.
 */
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { InstallGuide } from "@/components/pwa/install-guide";
import { useIsMobile, useIsStandalone, usePlatform } from "@/components/pwa/install-state";
import { hideInstallTip, useInstallTipHidden } from "@/components/pwa/install-tip";
import { notificationNote } from "@/components/push/notifications-text";
import { buttonClass, ROW_PRESS } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icons";
import { Window } from "@/components/ui/window";
import { APP_ROUTES, accountScreenRoute } from "@/lib/app-routes";
import type { HiddenTip } from "@/lib/appearance/ui-prefs";
import { setupTips, type SetupStep } from "@/lib/home/setup-tips";
import { useT } from "@/lib/i18n/client";
import { readState, turnOn, TURN_ON_FAILED, type NotificationState } from "@/lib/push/client";
import { setMyUiPref } from "@/server/appearance/actions";
import { getDeviceNudge, setDeviceNudge } from "@/server/devices/actions";

const noSubscribe = () => () => {};

export function SetupTips({
  hasPartner,
  hasCourses,
  hiddenTips,
  appName,
  backupFileOn,
  userId,
  pushOwnerKey,
  pushHasKey,
}: {
  /** null = couldn't be checked: no tip about it. */
  hasPartner: boolean | null;
  hasCourses: boolean | null;
  /** As saved on the account. */
  hiddenTips: HiddenTip[];
  appName: string;
  backupFileOn: boolean;
  userId: string;
  pushOwnerKey: string;
  /** The server can send notifications. Known with the page, so Home asks nothing more while it loads
   *  (a tapped link waits for such questions). */
  pushHasKey: boolean;
}) {
  const t = useT();
  const T = t.home.tips;
  const { guard } = useNeedsInternet();
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const standalone = useIsStandalone();
  const mobile = useIsMobile();
  const installHidden = useInstallTipHidden();
  const nudge = useSecondDevice();
  const [push, setPush] = useNotifications(standalone, pushHasKey);
  const [pushError, setPushError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [justHidden, setJustHidden] = useState<SetupStep[]>([]);
  const [open, setOpen] = useState<SetupStep | null>(null);

  // What this device can do is known only in the browser: nothing until then, so no tip flashes up and goes.
  if (!inBrowser || push === null) return null;

  const hidden = (s: SetupStep) => justHidden.includes(s) || hiddenTips.some((h) => h === s);
  const tips = setupTips({
    install: { done: standalone, hidden: installHidden, possible: true },
    secondDevice: { done: nudge.done, hidden: justHidden.includes("secondDevice"), possible: nudge.show },
    notifications: { done: push === "on", hidden: hidden("notifications"), possible: push !== "unsupported" && push !== "unavailable" },
    invitePartner: { done: hasPartner === true, hidden: hidden("invitePartner"), possible: hasPartner !== null },
    addCourses: { done: hasCourses === true, hidden: hidden("addCourses"), possible: hasCourses !== null },
  });
  if (tips.show.length === 0) return null;

  /** × : hidden here at once. Not saved (no internet) = it simply shows again next time. */
  function hide(step: SetupStep) {
    if (step === "install") return hideInstallTip();
    setJustHidden((l) => [...l, step]);
    if (step === "secondDevice") setDeviceNudge("never").catch(() => {});
    else if (step === "notifications") hideNotificationsTip();
    else setMyUiPref("hiddenTips", [...new Set([...hiddenTips, ...justHidden.filter(onAccount), step])]).catch(() => {});
  }

  async function notifications() {
    if (push !== "off") return setOpen("notifications");
    setBusy(true);
    setPushError(null);
    const r = await turnOn(userId, pushOwnerKey);
    setPush(r.state);
    if (r.error) setPushError(r.error === TURN_ON_FAILED ? t.push.turnOnFailed : r.error);
    else if (r.state === "blocked") setOpen("notifications");
    setBusy(false);
  }

  const ROWS: Record<SetupStep, { icon: IconName; title: string; text: string; href?: string; onClick?: () => void; needsInternet?: boolean }> = {
    install: { icon: "install", ...T.install, onClick: () => setOpen("install") },
    secondDevice: { icon: "devices", title: T.secondDevice.title, text: mobile ? T.secondDevice.phone : T.secondDevice.computer, onClick: () => setOpen("secondDevice") },
    notifications: { icon: "bell", ...T.notifications, onClick: notifications, needsInternet: true },
    invitePartner: { icon: "personPlus", ...T.invitePartner, href: accountScreenRoute(APP_ROUTES.accountPartners, APP_ROUTES.home) },
    addCourses: { icon: "cap", ...T.addCourses, href: APP_ROUTES.courses },
  };
  const close = () => setOpen(null);

  return (
    <section aria-labelledby="home-setup" className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="home-setup" className="text-section text-ink">{t.home.finishSetup}</h2>
        <span className="text-subhead text-ink-2">{t.home.setupDone(tips.done, tips.total)}</span>
      </div>
      <ul className="overflow-hidden rounded-card bg-surface shadow-card lg:grid lg:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] lg:gap-3.5 lg:overflow-visible lg:rounded-none lg:bg-transparent lg:shadow-none">
        {tips.show.map((step) => {
          const row = ROWS[step];
          const tap = `${ROW_PRESS} -ms-4 flex min-w-0 flex-1 items-center gap-3 py-3 ps-4 text-start disabled:opacity-50 lg:ms-0 lg:flex-col lg:items-start lg:gap-2 lg:p-4`;
          const body = <TipBody icon={row.icon} title={row.title} text={row.text} error={step === "notifications" ? pushError : null} />;
          return (
            <li key={step} className="ms-4 flex items-center gap-1 border-separator pe-1.5 [&+&]:border-t-[0.5px] lg:relative lg:ms-0 lg:items-stretch lg:rounded-card lg:bg-surface lg:pe-0 lg:shadow-card lg:[&+&]:border-t-0">
              {row.href ? (
                <Link href={row.href} className={tap}>{body}</Link>
              ) : (
                <button type="button" onClick={row.onClick} className={tap} {...(row.needsInternet ? guard(row.title, busy) : {})}>{body}</button>
              )}
              <button
                type="button"
                aria-label={`${t.home.hideTip}: ${row.title}`}
                title={t.home.hideTip}
                onClick={() => hide(step)}
                className="sd-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-3 [--sd-press-bg:var(--sd-fill)] [--sd-press-ink:var(--sd-ink)] lg:absolute lg:end-2.5 lg:top-2.5 lg:h-7 lg:w-7 lg:bg-fill lg:text-ink-2"
              >
                <Icon name="close" size={14} weight={2.4} />
              </button>
            </li>
          );
        })}
      </ul>
      {open === "install" && (
        <Window title={t.pwa.installTitle(appName)} onClose={close}>
          <InstallGuide appName={appName} backupFileOn={backupFileOn} onInstalled={close} />
        </Window>
      )}
      {open === "secondDevice" && (
        <Window title={T.secondDevice.title} onClose={close}>
          <p className="text-subhead text-ink">{t.devices.second.how}</p>
          <Link href={accountScreenRoute(APP_ROUTES.accountDevices, APP_ROUTES.home)} className={buttonClass("tinted")}>
            <span className="sd-press-text">{t.devices.titles.myDevices}</span>
          </Link>
        </Window>
      )}
      {open === "notifications" && (
        <Window title={T.notifications.title} onClose={close}>
          <p className="text-subhead text-ink">{notificationNote(push, t.push)}</p>
        </Window>
      )}
    </section>
  );
}

function TipBody({ icon, title, text, error }: { icon: IconName; title: string; text: string; error: ReactNode }) {
  return (
    <>
      <span aria-hidden className="flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-full bg-accent-tint text-link">
        <Icon name={icon} size={20} weight={1.9} />
      </span>
      <span className="sd-press-text sd-press-start flex min-w-0 flex-1 flex-col gap-px lg:gap-2">
        <span className="text-body font-semibold text-ink">{title}</span>
        <span className="text-footnote text-ink-2">{text}</span>
        {error && <span role="alert" className="text-footnote text-danger">{error}</span>}
      </span>
    </>
  );
}

/** Tips whose × is saved on the account (config uiPrefs.hiddenTips). */
function onAccount(step: SetupStep): step is HiddenTip {
  return step === "invitePartner" || step === "addCourses";
}

/**
 * More than one device? If not: show the tip? The server decides, so every device agrees. Asked only once
 * this device is set up: a first device registers itself after the page has loaded.
 */
function useSecondDevice(): { show: boolean; done: boolean } {
  const { status } = useDeviceKey();
  const ready = status.kind === "ready";
  const [nudge, setNudge] = useState({ show: false, done: false });
  useEffect(() => {
    if (!ready) return;
    let live = true;
    getDeviceNudge().then(
      (r) => live && r.ok && setNudge(r.data),
      () => {}, // offline: no tip
    );
    return () => {
      live = false;
    };
  }, [ready]);
  return nudge;
}

const PUSH_HIDDEN_KEY = "sd_notifications_tip_hidden";
function hideNotificationsTip() {
  localStorage.setItem(PUSH_HIDDEN_KEY, "1");
}

/** This device's notifications (null until known). A tip hidden here before counts as "can't": no need to ask the server. */
function useNotifications(standalone: boolean, hasKey: boolean) {
  const platform = usePlatform();
  const [state, setState] = useState<NotificationState | null>(null);
  useEffect(() => {
    if (platform === null) return;
    let live = true;
    readState(platform === "ios", standalone, hasKey).then(
      (s) => live && setState(s !== "on" && localStorage.getItem(PUSH_HIDDEN_KEY) !== null ? "unavailable" : s),
      () => live && setState("unavailable"), // offline: no tip
    );
    return () => {
      live = false;
    };
  }, [platform, standalone, hasKey]);
  return [state, setState] as const;
}
