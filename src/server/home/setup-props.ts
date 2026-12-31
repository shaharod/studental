/** What "Finish Setting Up" needs from the server, the same for Home and Account Settings. */
import "server-only";
import type { SetupProps } from "@/components/home/use-setup-steps";
import { appConfig } from "@/config/app.config";
import type { HiddenTip } from "@/lib/appearance/ui-prefs";
import type { ActionResult } from "@/lib/calendar/types";

export function setupProps({
  userId,
  partners,
  courses,
  hiddenTips,
  pushKey,
}: {
  userId: string;
  /** How many; null = couldn't be read. */
  partners: number | null;
  courses: number | null;
  hiddenTips: HiddenTip[];
  pushKey: ActionResult<string | null>;
}): SetupProps {
  return {
    hasPartner: partners === null ? null : partners > 0,
    hasCourses: courses === null ? null : courses > 0,
    hiddenTips,
    appName: appConfig.pwa.shortName,
    backupFileOn: appConfig.patients.backupFileOn && appConfig.patients.namesOn,
    userId,
    pushOwnerKey: appConfig.push.deviceOwnerKey,
    pushHasKey: pushKey.ok && pushKey.data !== null,
  };
}
