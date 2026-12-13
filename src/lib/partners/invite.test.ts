import { describe, expect, it } from "vitest";
import { JOIN_PARAM, JOIN_PATH, inviteLink, minutesLeft, tokenFromJoinPath, tokenFromText, withJoinParam } from "./invite";

const token = "Ab3_-xYz0123456789abc";

describe("invite links", () => {
  it("builds the link from the app's address", () => {
    expect(inviteLink("https://example.app/", token)).toBe(`https://example.app${JOIN_PATH}/${token}`);
  });

  it("finds the token in a pasted link or a bare token", () => {
    expect(tokenFromText(inviteLink("https://example.app", token))).toBe(token);
    expect(tokenFromText(`  ${inviteLink("http://192.168.1.5:3000", token)}/ \n`)).toBe(token);
    expect(tokenFromText(`${inviteLink("https://example.app", token)}?x=1`)).toBe(token);
    expect(tokenFromText(token)).toBe(token);
  });

  it("refuses anything else", () => {
    expect(tokenFromText("")).toBeNull();
    expect(tokenFromText("hello")).toBeNull();
    expect(tokenFromText("https://example.app/calendar")).toBeNull();
    expect(tokenFromText(`https://example.app${JOIN_PATH}/short`)).toBeNull();
    expect(tokenFromText(`https://example.app${JOIN_PATH}/${token}<script>`)).toBeNull();
  });

  it("reads the token from the join page's path only", () => {
    expect(tokenFromJoinPath(`${JOIN_PATH}/${token}`)).toBe(token);
    expect(tokenFromJoinPath(`/calendar/${token}`)).toBeNull();
    expect(tokenFromJoinPath(`${JOIN_PATH}/${token}/more`)).toBeNull();
  });

  it("carries the token through login", () => {
    expect(withJoinParam("/login", token)).toBe(`/login?${JOIN_PARAM}=${token}`);
    expect(withJoinParam("/login", null)).toBe("/login");
  });

  it("counts the minutes left, rounded up", () => {
    expect(minutesLeft(10 * 60_000, 0)).toBe(10);
    expect(minutesLeft(60_000 + 1, 0)).toBe(2);
    expect(minutesLeft(1, 0)).toBe(1);
    expect(minutesLeft(0, 0)).toBeNull();
  });
});
