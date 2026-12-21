"use client";
/**
 * Account Settings → This Device → Notifications (N1): turn push notifications on or off for this
 * device. Each device is its own (the permission belongs to the device). When it can't be turned on
 * here, one short line says why instead of the switch. Logic: src/lib/push/client.ts.
 */
import { useEffect, useState } from "react";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { useIsStandalone, usePlatform } from "@/components/pwa/install-state";
import { readState, turnOff, turnOn, type NotificationState } from "@/lib/push/client";

/** The line shown instead of the switch, per state. */
export const NOTIFICATION_NOTES: Partial<Record<NotificationState, string>> = {
  "ios-browser": "On iPhone, notifications work only in the installed app. Install it first (see above).",
  unsupported: "This browser can't show notifications.",
  unavailable: "Notifications aren't available yet.",
  blocked: "Notifications are blocked for this app. Allow them in the device's Settings, then come back.",
};

export const NOTIFICATIONS_HINT = "Get a notification for new booking requests and partner changes, even when the app is closed.";

export function NotificationsRow({ userId, ownerKey }: { userId: string; ownerKey: string }) {
  const platform = usePlatform(); // null until the page runs in the browser
  const standalone = useIsStandalone();
  const [state, setState] = useState<NotificationState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { guard } = useNeedsInternet();

  useEffect(() => {
    if (platform === null) return;
    let live = true;
    readState(platform === "ios", standalone).then(
      (s) => live && setState(s),
      () => live && setState("off"),
    );
    return () => {
      live = false;
    };
  }, [platform, standalone]);

  if (state === null) return null; // a moment, while the device and the server are asked

  const note = NOTIFICATION_NOTES[state];
  if (note) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">Notifications</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{note}</p>
      </div>
    );
  }

  const on = state === "on";
  async function toggle() {
    setBusy(true);
    setError(null);
    if (on) {
      const r = await turnOff();
      setState("off");
      if (!r.ok) setError(r.error);
    } else {
      const r = await turnOn(userId, ownerKey);
      setState(r.state);
      if (r.error) setError(r.error);
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <span id="notifications-label" className="text-sm font-medium">Notifications</span>
        <Switch on={on} onClick={toggle} labelledBy="notifications-label" {...guard("Notifications", busy)} />
      </div>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{NOTIFICATIONS_HINT}</p>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
    </div>
  );
}

/**
 * An on/off switch, black when on, grey when off. Sizes and colors set right here (not in
 * globals.css): phones may hold an old cached stylesheet.
 */
function Switch({
  on,
  onClick,
  labelledBy,
  disabled,
  title,
  "aria-label": ariaLabel,
}: {
  on: boolean;
  onClick: () => void;
  labelledBy: string;
  disabled?: boolean;
  title?: string;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={ariaLabel ? undefined : labelledBy}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      onClick={onClick}
      style={{
        position: "relative",
        flex: "none",
        width: 44,
        height: 26,
        borderRadius: 13,
        background: on ? "var(--foreground)" : "color-mix(in srgb, var(--foreground) 22%, transparent)",
        opacity: disabled ? 0.5 : 1,
        transition: "background-color 150ms",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute",
          top: 3,
          left: on ? 21 : 3,
          width: 20,
          height: 20,
          borderRadius: 10,
          background: "var(--background)",
          boxShadow: "0 1px 2px rgb(0 0 0 / 0.25)",
          transition: "left 150ms",
        }}
      />
    </button>
  );
}
