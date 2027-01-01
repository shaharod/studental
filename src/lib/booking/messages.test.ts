import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { getMessages } from "@/lib/i18n/messages";
import { confirmMessage, declineMessage, inviteMessage } from "./messages";

const LINK = "https://example.test/b/abc";
const START = "2027-01-10T10:00:00+02:00"; // a Sunday
const options = (locale: "en" | "he") => ({ formatLocale: appConfig.i18n.formatLocale[locale], timeZone: "Asia/Jerusalem" });

describe("the messages for a patient", () => {
  it("English, exactly", () => {
    const T = getMessages("en", null, false).booking;
    expect(inviteMessage(LINK, T)).toBe(`Pick a time that works for you: ${LINK}`);
    expect(confirmMessage(START, LINK, options("en"), T)).toBe(
      `I scheduled your appointment for Sunday, 10 January at 10:00. See you there! Details: ${LINK}`,
    );
    expect(declineMessage(LINK, T)).toBe(`That time doesn't work for me, could you pick another? ${LINK}`);
  });

  it("Hebrew: the day reads right after ל", () => {
    const T = getMessages("he", null, false).booking;
    expect(confirmMessage(START, LINK, options("he"), T)).toContain("קבעתי לך תור ליום ראשון, 10 בינואר בשעה 10:00.");
  });

  for (const locale of ["en", "he"] as const) {
    it(`${locale}: every message ends with the link, so a chat app makes it tappable`, () => {
      const T = getMessages(locale, null, false).booking;
      for (const m of [inviteMessage(LINK, T), confirmMessage(START, LINK, options(locale), T), declineMessage(LINK, T)]) {
        expect(m.endsWith(` ${LINK}`)).toBe(true);
      }
    });
  }
});
