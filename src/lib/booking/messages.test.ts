import { describe, expect, it } from "vitest";
import { getMessages } from "@/lib/i18n/messages";
import { confirmMessage, declineMessage, inviteMessage, withCode } from "./messages";

const CODE = "P-7K2M";
const LINK = "https://example.test/b/abc";

describe("withCode (patient names off)", () => {
  for (const locale of ["en", "he"] as const) {
    const T = getMessages(locale, null, false).booking;
    it(`${locale}: the code is alone on the last line of every message, the rest unchanged`, () => {
      const messages = [inviteMessage(undefined, LINK, T), confirmMessage(undefined, "Sunday 10:00", null, T), declineMessage(undefined, LINK, T)];
      for (const m of messages) {
        const lines = withCode(m, CODE, T).split("\n");
        expect(lines.pop()).toBe(T.whatsapp.yourCode(CODE));
        expect(lines.join("\n")).toBe(m);
      }
      expect(T.whatsapp.yourCode(CODE)).toContain(CODE);
    });
  }
});
