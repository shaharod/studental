/** Small display choices saved on the account (profiles.ui_prefs), the same on every device. */
import { appConfig } from "@/config/app.config";

type Allowed = typeof appConfig.uiPrefs;
export type HomeCoursesView = Allowed["homeCoursesView"][number];
export type HiddenTip = Allowed["hiddenTips"][number];
export type UiPrefs = { homeCoursesView: HomeCoursesView; hiddenTips: HiddenTip[] };

/** What the database holds, with defaults for what was never chosen; values this version doesn't know are left out. */
export function toUiPrefs(saved: unknown): UiPrefs {
  const { homeCoursesView, hiddenTips } = appConfig.uiPrefs;
  const s = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>;
  return {
    homeCoursesView: homeCoursesView.find((v) => v === s.homeCoursesView) ?? homeCoursesView[0],
    hiddenTips: hiddenTips.filter((t) => Array.isArray(s.hiddenTips) && s.hiddenTips.includes(t)),
  };
}
