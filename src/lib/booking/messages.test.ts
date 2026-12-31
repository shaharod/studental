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
    expect(inviteMessage(undefined, LINK, T)).toBe(`Hi! Pick a time that works for you: ${LINK}`);
    expect(confirmMessage(undefined, START, LINK, options("en"), T)).toBe(
      `Hi! I scheduled your appointment for Sunday, 10 January at 10:00. See you there! Details: ${LINK}`,
    );
    expect(declineMessage(undefined, LINK, T)).toBe(`Hi! That time doesn't work for me, could you pick another? ${LINK}`);
    expect(inviteMessage("Lexie Grey", LINK, T)).toMatch(/^Hi Lexie! /);
  });

  it("Hebrew: the day reads right after ל", () => {
    const T = getMessages("he", null, false).booking;
    expect(confirmMessage(undefined, START, LINK, options("he"), T)).toContain("קבעתי לך תור ליום ראשון, 10 בינואר בשעה 10:00.");
  });

  for (const locale of ["en", "he"] as const) {
    it(`${locale}: every message ends with the link, so a chat app makes it tappable`, () => {
      const T = getMessages(locale, null, false).booking;
      for (const m of [inviteMessage(undefined, LINK, T), confirmMessage(undefined, START, LINK, options(locale), T), declineMessage(undefined, LINK, T)]) {
        expect(m.endsWith(` ${LINK}`)).toBe(true);
      }
    });
  }
});
