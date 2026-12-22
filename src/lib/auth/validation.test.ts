import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { NAME_LETTERS_ONLY, nameRegex, nameSchema, passwordSchema, signInSchema, signUpSchema, totpCodeSchema } from "./validation";

const minLen = appConfig.auth.passwordMinLength;
/** A valid password of exactly n characters. */
const validPassword = (n: number) => ("Aa1" + "x".repeat(Math.max(0, n - 3))).slice(0, Math.max(n, 3));

describe("password rules", () => {
  it("accepts a password of the minimum length with lower, upper and digit", () => {
    expect(passwordSchema.safeParse(validPassword(minLen)).success).toBe(true);
  });
  it("rejects one character shorter than the minimum", () => {
    expect(passwordSchema.safeParse(validPassword(minLen - 1)).success).toBe(false);
  });
  it.each([
    ["no uppercase", (p: string) => p.toLowerCase()],
    ["no lowercase", (p: string) => p.toUpperCase()],
    ["no digit", (p: string) => p.replace(/\d/g, "z")],
  ])("rejects a password with %s", (_, mutate) => {
    expect(passwordSchema.safeParse(mutate(validPassword(minLen))).success).toBe(false);
  });
  it("matches minimum_password_length in supabase/config.jsonc", () => {
    const file = readFileSync(new URL("../../../supabase/config.jsonc", import.meta.url), "utf8");
    const match = file.match(/"minimum_password_length":\s*(\d+)/);
    expect(Number(match?.[1])).toBe(minLen);
  });
});

describe("sign-up and sign-in", () => {
  it("normalizes the email to lower case without spaces", () => {
    const r = signInSchema.parse({ email: "  Alice@Example.COM ", password: "x" });
    expect(r.email).toBe("alice@example.com");
  });
  it("rejects an invalid email", () => {
    expect(signInSchema.safeParse({ email: "not-an-email", password: "x" }).success).toBe(false);
  });
  it("requires a first and a last name", () => {
    const ok = { firstName: "Meredith", lastName: "Grey", email: "a@b.co", password: validPassword(minLen) };
    expect(signUpSchema.safeParse(ok).success).toBe(true);
    expect(signUpSchema.safeParse({ ...ok, firstName: "  " }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...ok, lastName: "" }).success).toBe(false);
  });
  it("tidies spaces and limits the length of a name", () => {
    expect(nameSchema.parse({ firstName: "  Mer  ", lastName: "Grey   Sloan " })).toEqual({ firstName: "Mer", lastName: "Grey Sloan" });
    const max = appConfig.profile.nameMaxLength;
    expect(nameSchema.safeParse({ firstName: "a".repeat(max), lastName: "b" }).success).toBe(true);
    expect(nameSchema.safeParse({ firstName: "a".repeat(max + 1), lastName: "b" }).success).toBe(false);
  });
});

describe("names: letters only (anti-scam, M5)", () => {
  const ok = ["Meredith", "Mary-Jane", "O'Brien", "O\u2019Brien", "Jo Ann", "José", "Zoë", "שָׁלוֹם", "ג׳ורג׳", "محمد", "नमस्ते", "Łukasz"];
  const bad = ["user1", "www.x.com", "a.b", "@cristina", "-Bob", "Bo$", "call 0501234567", "Bob/Ann", "Ann_Lee"];
  it.each(ok)("accepts %s", (n) => expect(nameSchema.safeParse({ firstName: n, lastName: n }).success).toBe(true));
  it.each(bad)("refuses %s with a clear message", (n) => {
    const r = nameSchema.safeParse({ firstName: n, lastName: "Grey" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe(NAME_LETTERS_ONLY);
  });
  it("sign-up uses the same rule", () => {
    expect(signUpSchema.safeParse({ firstName: "Mer1", lastName: "Grey", email: "m@test.local", password: "Aa1" + "x".repeat(20) }).success).toBe(false);
  });
  it("the separators come from config (text.nameSeparators)", () => {
    expect(nameRegex(" ").test("Mary-Jane")).toBe(false);
    expect(nameRegex(appConfig.text.nameSeparators).test("Mary-Jane")).toBe(true);
  });
});

describe("authenticator code", () => {
  it("accepts 6 digits, with or without a space", () => {
    expect(totpCodeSchema.parse({ code: "123 456" }).code).toBe("123456");
  });
  it.each(["12345", "1234567", "abcdef", ""])("rejects %j", (code) => {
    expect(totpCodeSchema.safeParse({ code }).success).toBe(false);
  });
});
