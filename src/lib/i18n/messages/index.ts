/**
 * All texts, joined by area. hebrew-lead owns this file: each area file is owned by one tab
 * (docs/hebrew-contract.md), so nobody needs to edit this one.
 */
import { resolveMessages } from "../resolve";
import type { AddressAs, Locale } from "../types";
import * as auth from "./auth";
import * as booking from "./booking";
import * as bookingPublic from "./bookingPublic";
import * as calendar from "./calendar";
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

const cache = new Map<string, Messages>();

/** The texts for one language and one "address me as" choice (resolved once, then reused). */
export function getMessages(locale: Locale, addressAs: AddressAs): Messages {
  const key = `${locale}:${addressAs ?? "n"}`;
  let found = cache.get(key);
  if (!found) {
    found = resolveMessages<Messages>(catalog(locale), locale === "he" ? addressAs : null);
    cache.set(key, found);
  }
  return found;
}

/** For tests: the raw catalogs. */
export const rawCatalogs = { en: catalog("en"), he: catalog("he") };
