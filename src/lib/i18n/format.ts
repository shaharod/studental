/**
 * Dates, times and numbers in the user's language, always in the app's time zone.
 * STUB from hebrew-lead: he-rtl owns this file and fills it in (then swaps the scattered
 * toLocale… / Luxon toFormat calls for these). A plain module: server and browser.
 * `formatLocale` = appConfig.i18n.formatLocale[locale] (server: formatLocaleOf; browser: useFormatLocale()).
 */
export type FormatOptions = { formatLocale: string; timeZone: string };
