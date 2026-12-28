import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { makeLoginCode, maskEmail, parseLoginCode } from "./login-code";

const { length } = appConfig.auth.loginCode;

describe("login code helpers", () => {
  it("masks the email but keeps the domain", () => {
    expect(maskEmail("callie@studental.test")).toBe("ca•••@studental.test");
    expect(maskEmail("a@x.test")).toBe("a•••@x.test");
    expect(maskEmail("nonsense")).toBe("•••");
  });

  it("reads a typed code, forgiving spaces and dashes", () => {
    const code = "1".repeat(length);
    expect(parseLoginCode(code, length)).toBe(code);
    expect(parseLoginCode(` ${code.slice(0, 3)} - ${code.slice(3)} `, length)).toBe(code);
    expect(parseLoginCode(code.slice(1), length)).toBeNull();
    expect(parseLoginCode(`${code}1`, length)).toBeNull();
    expect(parseLoginCode("abcdef", length)).toBeNull();
    expect(parseLoginCode(null, length)).toBeNull();
  });

  it("makes codes of the right length from digits only", () => {
    const rnd = (a: Uint32Array) => crypto.getRandomValues(a);
    for (let i = 0; i < 50; i++) expect(makeLoginCode(length, rnd)).toMatch(new RegExp(`^\\d{${length}}$`));
  });

  it("skips random numbers that would make some digits likelier", () => {
    const values = [0xffff_ffff, 7];
    let i = 0;
    const rnd = (a: Uint32Array) => {
      a[0] = values[Math.min(i++, values.length - 1)];
      return a;
    };
    expect(makeLoginCode(1, rnd)).toBe("7");
  });
});
