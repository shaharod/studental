"use client";
/**
 * Account Settings → This Device → Notifications (N1): turn push notifications on or off for this
 * device. Each device is its own (the permission belongs to the device). When it can't be turned on
 * here, one short line says why instead of the switch. Logic: src/lib/push/client.ts.
 */
import { useEffect, useState } from "react";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { useIsStandalone, usePlatform } from "@/components/pwa/install-state";
import { SettingsError, SettingsText } from "@/components/settings/settings-parts";
import { Icon } from "@/components/ui/icons";
import { Card, CardRow } from "@/components/ui/card";
import { readState, turnOff, turnOn, TURN_ON_FAILED, type NotificationState } from "@/lib/push/client";
import { notificationNote } from "./notifications-text";
import { useT } from "@/lib/i18n/client";

export function NotificationsRow({ userId, ownerKey }: { userId: string; ownerKey: string }) {
  const platform = usePlatform(); // null until the page runs in the browser
  const standalone = useIsStandalone();
  const [state, setState] = useState<NotificationState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { guard } = useNeedsInternet();
  const t = useT();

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

  const note = notificationNote(state, t.push);
  if (note) {
    return (
      <>
        <Card>
          <CardRow icon={<Icon name="bell" size={18} />} label={t.push.row} />
        </Card>
        <SettingsText below>{note}</SettingsText>
      </>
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
      if (r.error) setError(r.error === TURN_ON_FAILED ? t.push.turnOnFailed : r.error);
    }
    setBusy(false);
  }

  return (
    <>
      <Card>
        <CardRow
          icon={<Icon name="bell" size={18} />}
          label={<span id="notifications-label">{t.push.row}</span>}
          value={<Switch on={on} onClick={toggle} labelledBy="notifications-label" {...guard(t.push.row, busy)} />}
        />
      </Card>
      <SettingsText below>{t.push.hint}</SettingsText>
      {error && <SettingsError inset>{error}</SettingsError>}
    </>
  );
}

/**
 * An on/off switch, blue when on, grey when off. Sizes set right here (not in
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
        display: "block",
        position: "relative",
        flex: "none",
        width: 51,
        height: 31,
        borderRadius: 16,
        background: on ? "var(--sd-accent)" : "var(--sd-fill)",
        opacity: disabled ? 0.5 : 1,
        transition: "background-color 150ms",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute",
          top: 2,
          insetInlineStart: on ? 22 : 2,
          width: 27,
          height: 27,
          borderRadius: 14,
          background: "var(--sd-on-accent)",
          boxShadow: "0 2px 4px rgb(0 0 0 / 0.2)",
          transition: "inset-inline-start 150ms",
        }}
      />
    </button>
  );
}
