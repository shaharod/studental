import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { toUiPrefs } from "./ui-prefs";

const { homeCoursesView: views, hiddenTips: tips } = appConfig.uiPrefs;

describe("toUiPrefs", () => {
  it("fills in the defaults", () => {
    const defaults = { homeCoursesView: views[0], hiddenTips: [] };
    expect(toUiPrefs({})).toEqual(defaults);
    expect(toUiPrefs(null)).toEqual(defaults);
    expect(toUiPrefs({ homeCoursesView: 3, hiddenTips: "x" })).toEqual(defaults);
  });
  it("keeps known values and leaves out unknown ones", () => {
    const last = views[views.length - 1];
    expect(toUiPrefs({ homeCoursesView: last, hiddenTips: ["old-tip", tips[0]] })).toEqual({ homeCoursesView: last, hiddenTips: [tips[0]] });
  });
});
