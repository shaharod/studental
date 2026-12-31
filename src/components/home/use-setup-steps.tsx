"use client";
/**
 * "Finish Setting Up", shared by Home's section and Account Settings' screen: which steps are left, closing
 * one with × and showing it again, and what a tap on a step does.
 * Installing and notifications belong to this device; the others, and hiding the whole section, to the account.
 *  - Install the App: the install steps (or Chrome's own install window).
 *  - Add a Second Device: how to; × = "never again" on the account (Start Over brings it back).
 *  - Turn On Notifications: asks right away; where this device can't, the step has a line saying why and no button.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { useNeedsInternet, type GuardProps } from "@/components/offline/needs-internet";
import { InstallGuide } from "@/components/pwa/install-guide";
import { useIsMobile, useIsStandalone, usePlatform } from "@/components/pwa/install-state";
import { notificationNote } from "@/components/push/notifications-text";
import { buttonClass } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icons";
import { Window } from "@/components/ui/window";
import { APP_ROUTES, accountScreenRoute } from "@/lib/app-routes";
import type { HiddenTip } from "@/lib/appearance/ui-prefs";
import type { ActionResult } from "@/lib/calendar/types";
import { setupSteps, type SetupStep, type SetupSteps } from "@/lib/home/setup-tips";
import { useT } from "@/lib/i18n/client";
import { readState, turnOn, TURN_ON_FAILED, type NotificationState } from "@/lib/push/client";
import { setMyHiddenTip } from "@/server/appearance/actions";
import { getDeviceNudge, setDeviceNudge } from "@/server/devices/actions";
import { setDeviceTipHidden, useDeviceTipHidden } from "./device-tips";

const noSubscribe = () => () => {};

export type SetupProps = {
  /** null = couldn't be checked: no step about it. */
  hasPartner: boolean | null;
  hasCourses: boolean | null;
  /** As saved on the account. */
  hiddenTips: HiddenTip[];
  appName: string;
  backupFileOn: boolean;
  userId: string;
  pushOwnerKey: string;
  /** The server can send notifications. Known with the page, so it asks nothing more while it loads
   *  (a tapped link waits for such questions). */
  pushHasKey: boolean;
};

export type SetupRow = {
  icon: IconName;
  title: string;
  text: string;
  /** Why it can't be done on this device; the step is then not a button. */
  note?: string;
  error?: string | null;
  href?: string;
  onClick?: () => void;
  /** For the button (off while offline or busy). */
  guard?: GuardProps;
};

export type Setup = {
  /** null = not known yet: what this device can do is known only in the browser. */
  steps: SetupSteps | null;
  isHidden: (step: SetupStep) => boolean;
  rows: Record<SetupStep, SetupRow>;
  /** × on Home, and "Show on Home" in Account Settings. */
  setHidden: (step: SetupStep, hidden: boolean) => Promise<ActionResult>;
  sectionHidden: boolean;
  setSectionHidden: (hidden: boolean) => Promise<ActionResult>;
  /** The open window of a tapped step, if any. */
  windows: ReactNode;
};

/** `from`: the page the steps' Account Settings screens go back to. */
export function useSetupSteps(p: SetupProps, from?: string): Setup {
  const t = useT();
  const T = t.home.tips;
  const router = useRouter();
  const { guard } = useNeedsInternet();
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const standalone = useIsStandalone();
  const mobile = useIsMobile();
  const installHidden = useDeviceTipHidden("install");
  const notificationsHidden = useDeviceTipHidden("notifications");
  const [second, setSecond] = useSecondDevice();
  const { phoneBrowser, namesOn } = useDeviceKey();
  const [push, setPush] = useNotifications(standalone, p.pushHasKey);
  const [pushError, setPushError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [accountTipHidden, saveOnAccount] = useAccountTips(p.hiddenTips, save);
  const [open, setOpen] = useState<SetupStep | null>(null);

  const isHidden = (step: SetupStep) =>
    step === "install" ? installHidden : step === "notifications" ? notificationsHidden : step === "secondDevice" ? !second?.show : accountTipHidden(step);

  const known = (step: SetupStep, done: boolean | null | undefined) => (done === null || done === undefined ? null : { done, hidden: isHidden(step) });
  const steps =
    inBrowser && push !== null
      ? setupSteps({
          install: known("install", standalone),
          // Its reason is keeping the names safe: not asked for while names are off.
          secondDevice: namesOn ? known("secondDevice", second?.done) : null,
          notifications: known("notifications", push === "unknown" ? null : push === "on"),
          invitePartner: known("invitePartner", p.hasPartner),
          addCourses: known("addCourses", p.hasCourses),
        }, phoneBrowser || !namesOn ? ["secondDevice"] : [])
      : null;

  /** The caller shows the new choice at once, and the old one again when this fails (no internet). */
  async function save(send: () => Promise<ActionResult>): Promise<ActionResult> {
    const r = await send().catch((): ActionResult => ({ ok: false, error: t.home.setupSaveFailed }));
    // Home and Account Settings may be kept in the browser as they were: ask for them again.
    if (r.ok) router.refresh();
    return r;
  }
  async function setHidden(step: SetupStep, hidden: boolean): Promise<ActionResult> {
    if (step === "install" || step === "notifications") {
      setDeviceTipHidden(step, hidden);
      return { ok: true, data: null };
    }
    if (step !== "secondDevice") return saveOnAccount(step, hidden);
    setSecond((s) => s && { ...s, show: !hidden });
    const r = await save(() => setDeviceNudge(hidden ? "never" : "show"));
    if (!r.ok) setSecond((s) => s && { ...s, show: hidden });
    return r;
  }

  async function notifications() {
    if (push !== "off") return setOpen("notifications");
    setBusy(true);
    setPushError(null);
    const r = await turnOn(p.userId, p.pushOwnerKey);
    setPush(r.state);
    if (r.error) setPushError(r.error === TURN_ON_FAILED ? t.push.turnOnFailed : r.error);
    else if (r.state === "blocked") setOpen("notifications");
    setBusy(false);
  }

  const pushNote =
    push === "ios-browser" || (push === "unsupported" && !standalone)
      ? T.notifications.needsApp
      : push === "unsupported" || push === "unavailable"
        ? notificationNote(push, t.push)
        : undefined;
  const rows: Record<SetupStep, SetupRow> = {
    install: { icon: "install", ...T.install, onClick: () => setOpen("install") },
    secondDevice: { icon: "devices", title: T.secondDevice.title, text: mobile ? T.secondDevice.phone : T.secondDevice.computer, onClick: () => setOpen("secondDevice") },
    notifications: { icon: "bell", title: T.notifications.title, text: T.notifications.text, note: pushNote, error: pushError, onClick: notifications, guard: guard(T.notifications.title, busy) },
    invitePartner: { icon: "personPlus", ...T.invitePartner, href: accountScreenRoute(APP_ROUTES.accountPartners, from) },
    addCourses: { icon: "cap", ...T.addCourses, href: APP_ROUTES.courses },
  };

  const close = () => setOpen(null);
  const windows = (
    <>
      {open === "install" && (
        <Window title={t.pwa.installTitle(p.appName)} onClose={close}>
          <InstallGuide appName={p.appName} backupFileOn={p.backupFileOn} onInstalled={close} />
        </Window>
      )}
      {open === "secondDevice" && (
        <Window title={T.secondDevice.title} onClose={close}>
          <p className="text-subhead text-ink">{t.devices.second.how}</p>
          <Link href={accountScreenRoute(APP_ROUTES.accountDevices, from)} className={buttonClass("tinted")}>
            <span className="sd-press-text">{t.devices.titles.myDevices}</span>
          </Link>
        </Window>
      )}
      {open === "notifications" && push !== null && push !== "unknown" && (
        <Window title={T.notifications.title} onClose={close}>
          <p className="text-subhead text-ink">{notificationNote(push, t.push)}</p>
        </Window>
      )}
    </>
  );

  return {
    steps,
    isHidden,
    rows,
    setHidden,
    sectionHidden: accountTipHidden("section"),
    setSectionHidden: (hidden) => saveOnAccount("section", hidden),
    windows,
  };
}

/** A step's icon and texts, inside its button (or on their own when it can't be done here). */
export function StepBody({ row, mark, card = false }: { row: SetupRow; mark?: string; /** On a small card of its own on computers. */ card?: boolean }) {
  return (
    <>
      <span aria-hidden className="flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-full bg-accent-tint text-link">
        <Icon name={row.icon} size={20} weight={1.9} />
      </span>
      <span className={`sd-press-text sd-press-start flex min-w-0 flex-1 flex-col gap-px ${card ? "lg:gap-2" : ""}`}>
        <span className="text-body font-semibold text-ink">{row.title}</span>
        <span className="text-footnote text-ink-2">{row.text}</span>
        {row.note && <span className="pt-0.5 text-caption text-ink-2">{row.note}</span>}
        {mark && <span className="pt-0.5 text-caption font-semibold text-ink-2">{mark}</span>}
        {row.error && <span role="alert" className="text-footnote text-danger">{row.error}</span>}
      </span>
    </>
  );
}

/** A step: a link, a button, or (when it can't be done here) plain text. */
export function StepAction({ row, className, press, children }: { row: SetupRow; className: string; press: string; children: ReactNode }) {
  if (row.note) return <div className={className}>{children}</div>;
  if (row.href) return <Link href={row.href} className={`${press} ${className}`}>{children}</Link>;
  return <button type="button" onClick={row.onClick} className={`${press} ${className}`} {...row.guard}>{children}</button>;
}

/**
 * What is off Home on the account: as the server last said, with this page's own changes on top. A change
 * leaves when the server's next answer includes it, or when it couldn't be saved.
 */
function useAccountTips(saved: HiddenTip[], save: (send: () => Promise<ActionResult>) => Promise<ActionResult>) {
  const [changes, setChanges] = useState<Partial<Record<HiddenTip, { hidden: boolean; saved: boolean }>>>({});
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    setChanges((c) => Object.fromEntries(Object.entries(c).filter(([, change]) => change && !change.saved)));
  }
  const isHidden = (tip: HiddenTip) => changes[tip]?.hidden ?? saved.includes(tip);
  async function set(tip: HiddenTip, hidden: boolean): Promise<ActionResult> {
    const before = changes[tip];
    setChanges((c) => ({ ...c, [tip]: { hidden, saved: false } }));
    const r = await save(async () => {
      const sent = await setMyHiddenTip(tip, hidden);
      // Before the page asks the server again.
      if (sent.ok) setChanges((c) => ({ ...c, [tip]: { hidden, saved: true } }));
      return sent;
    });
    // Back to how it was: the change before this one, which the server's answer may not include yet.
    if (!r.ok) setChanges((c) => ({ ...c, [tip]: before }));
    return r;
  }
  return [isHidden, set] as const;
}

/**
 * More than one device? If not: is its step on Home? The server decides, so every device agrees. Asked only
 * once this device is set up: a first device registers itself after the page has loaded. null = not known.
 */
function useSecondDevice() {
  const { status } = useDeviceKey();
  const ready = status.kind === "ready";
  const [second, setSecond] = useState<{ show: boolean; done: boolean } | null>(null);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    getDeviceNudge().then(
      (r) => live && r.ok && setSecond(r.data),
      () => {}, // offline: no step
    );
    return () => {
      live = false;
    };
  }, [ready]);
  return [second, setSecond] as const;
}

/** This device's notifications: null until asked, "unknown" when that failed (offline). */
function useNotifications(standalone: boolean, hasKey: boolean) {
  const platform = usePlatform();
  const [state, setState] = useState<NotificationState | "unknown" | null>(null);
  useEffect(() => {
    if (platform === null) return;
    let live = true;
    readState(platform === "ios", standalone, hasKey).then(
      (s) => live && setState(s),
      () => live && setState("unknown"),
    );
    return () => {
      live = false;
    };
  }, [platform, standalone, hasKey]);
  return [state, setState] as const;
}
