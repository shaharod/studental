/**
 * What changed on the app's screens since the user guide was last brought up to date.
 * The marker, docs/manual/guide-matches.txt, holds the commit the guide was last checked against
 * (the /update-manual skill moves it forward). Screens = src/app, src/components and the settings file.
 * The guide's own page and files don't count.
 *
 *   node docs/manual/changes.ts          a list for reading (commits + files), or "Guide is up to date."
 *   node docs/manual/changes.ts --hook   for Claude Code's session-start hook: says nothing when up to date,
 *                                        else a short reminder for Claude (JSON).
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const marker = readFileSync(join(here, "guide-matches.txt"), "utf8").trim();
const SCREENS = ["src/app", "src/components", "src/config/app.config.ts"];
const NOT_SCREENS = [":!src/app/(settings)/guide", ":!src/components/guide-link.tsx"];

const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const range = `${marker}..HEAD`;
const files = git("diff", "--name-only", range, "--", ...SCREENS, ...NOT_SCREENS).split("\n").filter(Boolean);
const commits = git("log", "--no-merges", "--format=%h %ad %s", "--date=short", range, "--", ...SCREENS, ...NOT_SCREENS)
  .split("\n")
  .filter(Boolean);

if (process.argv.includes("--hook")) {
  if (files.length === 0) process.exit(0);
  const text =
    `User guide reminder: ${commits.length} commit(s) changed screens since the guide was last updated ` +
    `(marker ${marker} in docs/manual/guide-matches.txt; ${files.length} file(s)). ` +
    "A visible change isn't done until the guide is updated: when this session's screen work is finished, " +
    "remind the user and offer /update-manual (run `node docs/manual/changes.ts` for the list).";
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: text } }));
} else if (files.length === 0) {
  console.log(`Guide is up to date (checked against ${marker}).`);
} else {
  console.log(`Since ${marker} (the guide's last update):\n\nCommits that changed screens:\n${commits.map((c) => `  ${c}`).join("\n")}`);
  console.log(`\nScreen files changed:\n${files.map((f) => `  ${f}`).join("\n")}`);
}
