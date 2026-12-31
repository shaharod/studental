/**
 * All texts, joined by area. hebrew-lead owns this file: each area file is owned by one tab
 * (docs/hebrew-contract.md), so nobody needs to edit this one.
 */
import { appConfig } from "@/config/app.config";
import { isGendered, resolveMessages } from "../resolve";
import type { AddressAs, Locale } from "../types";
import * as auth from "./auth";
import * as booking from "./booking";
import * as bookingPublic from "./bookingPublic";
import * as calendar from "./calendar";
import * as codesOnly from "./codes-only";
import * as common from "./common";
import * as courses from "./courses";
import * as devices from "./devices";
import * as email from "./email";
import * as errors from "./errors";
import * as home from "./home";
import * as inbox from "./inbox";
import * as legal from "./legal";
import * as nav from "./nav";
import * as notices from "./notices";
import * as offline from "./offline";
import * as patients from "./patients";
import * as push from "./push";
import * as pwa from "./pwa";
import * as schedule from "./schedule";
import * as settings from "./settings";
import * as ui from "./ui";

const areas = {
  auth, booking, bookingPublic, calendar, common, courses, devices, email, errors, home,
  inbox, legal, nav, notices, offline, patients, push, pwa, schedule, settings, ui,
};
type Areas = typeof areas;

/** What `t` looks like: `t.patients.title`, `t.common.save`, `t.offline.waitingToSend(3)`. */
export type Messages = { [A in keyof Areas]: Areas[A]["en"] };

function catalog(locale: Locale): unknown {
  return Object.fromEntries(Object.entries(areas).map(([name, area]) => [name, area[locale]]));
}

/** The catalog with other texts laid over some of its texts. */
function layOver(base: unknown, over: unknown): unknown {
  if (over === undefined) return base;
  if (!over || typeof over !== "object" || isGendered(over) || !base || typeof base !== "object") return over;
  return { ...base, ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, layOver((base as Record<string, unknown>)[k], v)])) };
}

const cache = new Map<string, Messages>();

/**
 * The texts for one language and one "address me as" choice (resolved once, then reused).
 * `namesOn`: config patients.namesOn; off = the codes-only texts (./codes-only.ts) over the normal ones.
 */
export function getMessages(locale: Locale, addressAs: AddressAs, namesOn: boolean = appConfig.patients.namesOn): Messages {
  const key = `${locale}:${addressAs ?? "n"}:${namesOn}`;
  let found = cache.get(key);
  if (!found) {
    found = resolveMessages<Messages>(namesOn ? catalog(locale) : layOver(catalog(locale), codesOnly[locale]), locale === "he" ? addressAs : null);
    cache.set(key, found);
  }
  return found;
}

/** For tests: the raw catalogs. */
export const rawCatalogs = { en: catalog("en"), he: catalog("he") };
