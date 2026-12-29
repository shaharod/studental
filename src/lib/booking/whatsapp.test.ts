import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { bookingRoute } from "@/lib/app-routes";
import { getMessages } from "@/lib/i18n/messages";
import { confirmMessage, declineMessage, firstName, inviteMessage, waitingTitle } from "./messages";
import { bookingUrl, whatsappLink, whatsappNumber } from "./whatsapp";

const wa = { url: appConfig.booking.whatsappUrl, countryCode: appConfig.booking.phoneCountryCode };
const cc = wa.countryCode;

describe("whatsappNumber", () => {
  it("turns a local number (leading 0) into the international one", () => {
    expect(whatsappNumber("050-123 4567", cc)).toBe(`${cc}501234567`);
  });
  it("keeps a number that already has the country code", () => {
    expect(whatsappNumber(`+${cc} 50 123 4567`, cc)).toBe(`${cc}501234567`);
    expect(whatsappNumber(`00${cc}501234567`, cc)).toBe(`${cc}501234567`);
    expect(whatsappNumber(`${cc}501234567`, cc)).toBe(`${cc}501234567`);
  });
  it("keeps another country's number written with +", () => {
    expect(whatsappNumber("+44 20 7946 0000", cc)).toBe("442079460000");
  });
  it("is null without digits", () => {
    expect(whatsappNumber("", cc)).toBeNull();
    expect(whatsappNumber(" - ", cc)).toBeNull();
  });
});

describe("whatsappLink", () => {
  it("opens the patient's chat with the message", () => {
    const link = whatsappLink("0501234567", "Hi Lexie, a & b?", wa);
    expect(link).toBe(`${wa.url}${cc}501234567?text=${encodeURIComponent("Hi Lexie, a & b?")}`);
    expect(decodeURIComponent(new URL(link).searchParams.get("text")!)).toBe("Hi Lexie, a & b?");
  });
  it("without a number lets WhatsApp ask for the chat", () => {
    expect(whatsappLink("", "x", wa)).toBe(`${wa.url}?text=x`);
  });
});

describe("bookingUrl", () => {
  it("is the origin + the public route", () => {
    expect(bookingUrl("https://example.test/", "abc")).toBe(`https://example.test${bookingRoute("abc")}`);
  });
});

describe("messages", () => {
  const link = "https://example.test/b/abc";
  it("greets by first name, or plainly without a name", () => {
    expect(firstName("  Lexie  Hunt ")).toBe("Lexie");
    expect(inviteMessage("Lexie Hunt", link)).toBe(`Hi Lexie, please choose a time for your appointment: ${link}`);
    expect(inviteMessage("", link)).toBe(`Hi, please choose a time for your appointment: ${link}`);
  });
  it("confirms with the time and, when given, the address", () => {
    expect(confirmMessage("Lexie", "Tue 17 Dec, 10:00–13:00", "Clinic 2")).toBe(
      "Hi Lexie, your appointment is confirmed: Tue 17 Dec, 10:00–13:00, Clinic 2.",
    );
    expect(confirmMessage("Lexie", "Tue 17 Dec, 10:00–13:00", null)).toBe(
      "Hi Lexie, your appointment is confirmed: Tue 17 Dec, 10:00–13:00.",
    );
  });
  it("declines with the same link", () => {
    expect(declineMessage("Lexie", link)).toBe(`Hi Lexie, that time doesn't work, please pick another: ${link}`);
  });
  it("names the waiting block, leaving out what is missing", () => {
    expect(waitingTitle("Filling", "Lexie")).toBe("Waiting · Filling · Lexie");
    expect(waitingTitle(null, "P-AB12")).toBe("Waiting · P-AB12");
  });
  it("writes the messages in the owner's language (Hebrew)", () => {
    const T = getMessages("he", null).booking;
    expect(inviteMessage("Lexie Hunt", link, T)).toBe(`היי Lexie, אפשר לבחור מועד לתור כאן: ${link}`);
    expect(inviteMessage("", link, T)).toBe(`היי, אפשר לבחור מועד לתור כאן: ${link}`);
    expect(waitingTitle("Filling", null, T)).toBe("ממתין · Filling");
  });
});
