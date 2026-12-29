import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { dirOf, fromAcceptLanguage, pickLocale, toAddressAs } from "./negotiate";

const { locales, defaultLocale } = appConfig.i18n;
const other = locales.find((l) => l !== defaultLocale) ?? defaultLocale;

describe("language choice", () => {
  it("reads the browser language by quality", () => {
    expect(fromAcceptLanguage("he-IL,he;q=0.9,en-US;q=0.8", locales)).toBe("he");
    expect(fromAcceptLanguage("fr-FR,en;q=0.5,he;q=0.7", locales)).toBe("he");
    expect(fromAcceptLanguage("en-US,en;q=0.9", locales)).toBe("en");
    expect(fromAcceptLanguage("iw-IL", locales)).toBe("he");
    expect(fromAcceptLanguage("fr-FR,de;q=0.5", locales)).toBeNull();
    expect(fromAcceptLanguage("he;q=0", locales)).toBeNull();
    expect(fromAcceptLanguage(null, locales)).toBeNull();
  });
  it("a saved choice wins, then the browser, then the default", () => {
    expect(pickLocale(other, "xx", locales, defaultLocale)).toBe(other);
    expect(pickLocale("xx", `${other}-XX`, locales, defaultLocale)).toBe(other);
    expect(pickLocale(undefined, "xx", locales, defaultLocale)).toBe(defaultLocale);
  });
  it("direction and address-as", () => {
    expect(dirOf("he")).toBe("rtl");
    expect(dirOf("en")).toBe("ltr");
    expect(toAddressAs("f")).toBe("f");
    expect(toAddressAs("x")).toBeNull();
  });
});
