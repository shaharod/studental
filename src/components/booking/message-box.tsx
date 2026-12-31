"use client";
/**
 * A ready message for the patient: its text, "Send on WhatsApp" (the patient's own chat) and Copy Message.
 * While names are off (config patients.namesOn) there is no phone number, so only Copy Message.
 */
import { useDeviceKey } from "@/components/devices/device-key";
import { NamesInApp } from "@/components/devices/names-in-app";
import { bigButtonClass } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { whatsappLink } from "@/lib/booking/whatsapp";
import type { CalendarSettings } from "@/lib/calendar/types";
import { useT } from "@/lib/i18n/client";
import { CopyMessage } from "./copy-message";

export function MessageBox({ message, phone, settings }: { message: string; phone: string | undefined; settings: CalendarSettings }) {
  const t = useT();
  const { phoneBrowser } = useDeviceKey();
  const wa = { url: settings.booking.whatsappUrl, countryCode: settings.booking.phoneCountryCode };
  return (
    <div className="flex flex-col gap-3 text-subhead">
      <p className="rounded-field bg-surface-2 px-3 py-2 break-words select-all">{message}</p>
      {settings.namesOn && (
        <>
          {!phone && <p className="text-ink-2">{phoneBrowser ? t.devices.phoneBrowser.whichChat : t.booking.noPhone}</p>}
          <NamesInApp />
          <a href={whatsappLink(phone ?? "", message, wa)} target="_blank" rel="noopener noreferrer" className={bigButtonClass("filled")}>
            <Icon name="chat" />
            <span className="sd-press-text">{t.booking.sendWhatsApp}</span>
          </a>
        </>
      )}
      <CopyMessage message={message} main={!settings.namesOn} />
    </div>
  );
}
