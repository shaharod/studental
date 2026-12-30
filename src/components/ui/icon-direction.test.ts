import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// <Icon name="back" | "forward" | "logOut"> turns around in Hebrew by itself; the plain chevrons
// (<ChevronLeftIcon>, <ChevronRightIcon>) don't. Turned twice, an arrow points the wrong way.
const SRC = join(process.cwd(), "src");
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));

describe("arrows in Hebrew", () => {
  it("no icon that turns by itself is inside another sd-flip-rtl", () => {
    const twice = files.flatMap((f) =>
      [...readFileSync(join(SRC, f), "utf8").matchAll(/<(\w+)[^<>]*sd-flip-rtl[^<>]*>\s*<Icon\s+name="(back|forward|logOut)"/g)].map((m) => `${f}: ${m[2]}`),
    );
    expect(twice).toEqual([]);
  });
});
