import { appConfig } from "@/config/app.config";
import { getMessages } from "@/lib/i18n/messages";
import { dirOf } from "@/lib/i18n/negotiate";

/**
 * The look of the two pages shown with no internet (src/app/pwa/offline, src/app/pwa/not-saved).
 * They are plain HTML that must work without the app's stylesheet, so the design colors they need are
 * repeated here. plain-page.test.ts checks that they equal the ones in src/app/globals.css.
 */
export const PLAIN_PAGE_COLORS = {
  light: { page: "#f2f2f7", surface: "#ffffff", ink: "#1d1d1f", "ink-2": "#6e6e73", accent: "#0071e3", "on-accent": "#ffffff" },
  dark: { page: "#000000", surface: "#1c1c1e", ink: "#f5f5f7", "ink-2": "#98989d", accent: "#0a84ff" },
} as const;

const vars = (colors: Record<string, string>) =>
  Object.entries(colors).map(([name, value]) => `--${name}: ${value};`).join(" ");

/** The <style> text both pages start with: grey page, white card, large title, blue capsule button. */
export const PLAIN_PAGE_CSS = `
  :root { color-scheme: light dark; ${vars(PLAIN_PAGE_COLORS.light)} }
  @media (prefers-color-scheme: dark) { :root { ${vars(PLAIN_PAGE_COLORS.dark)} } }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100dvh; background: var(--page); color: var(--ink); line-height: 1.45;
         font-family: system-ui, -apple-system, "Segoe UI", Arial, sans-serif; font-size: 1.0625rem; }
  h1 { margin: 0; white-space: nowrap; font-size: clamp(1rem, 5.6vw, 1.75rem); /* one line on any phone */ line-height: 1.2; font-weight: 700; letter-spacing: -0.02em; }
  p { margin: 0; color: var(--ink-2); }
  .card { background: var(--surface); border-radius: 1rem; padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; }
  .main-button { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 2.75rem; padding: 0 1.25rem;
                 border: 0; border-radius: 999px; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 500;
                 text-decoration: none; cursor: pointer; }
`;

/**
 * Both languages are in each plain page (they are built once, for everyone): every text is a pair of
 * <span data-l="en"> / <span data-l="he">, and the page script (PWA_PATHS.notSavedScript) picks one from
 * the saved choice (cookie i18n.localeCookie) or the browser's language, and sets <html lang dir>.
 * Until it runs (or without it) the default language shows.
 */
export const PLAIN_PAGE_LANG_CSS = `
  html:not([data-lang]) [data-l]:not([data-l="${appConfig.i18n.defaultLocale}"]) { display: none; }
  html[data-lang] [data-l] { display: none; }
  ${appConfig.i18n.locales.map((l) => `html[data-lang="${l}"] [data-l="${l}"] { display: revert; }`).join("\n  ")}
  html[dir="rtl"] .back svg { transform: scaleX(-1); }
`;

type PlainTexts = ReturnType<typeof getMessages>["errors"]["plain"];

/** One text in every language, as spans (the strings are ours; escaped anyway). */
export function bothLanguages(pick: (t: PlainTexts) => string): string {
  return appConfig.i18n.locales
    .map((l) => `<span data-l="${l}" lang="${l}">${escapeText(pick(getMessages(l, null).errors.plain))}</span>`)
    .join("");
}

function escapeText(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
}

/**
 * The language part of the plain pages' script: cookie, else the browser's first matching language,
 * else the default. Plain browser JavaScript (a string), no app code.
 */
export function plainLangScript(): string {
  const { locales, defaultLocale, localeCookie } = appConfig.i18n;
  const rtlLocales = locales.filter((l) => dirOf(l) === "rtl");
  return `(function () {
  var locales = ${JSON.stringify(locales)};
  var m = document.cookie.match(/(?:^|; )${localeCookie}=([^;]+)/);
  var lang = m && locales.indexOf(m[1]) >= 0 ? m[1] : null;
  if (!lang) {
    var prefs = navigator.languages || [navigator.language || ""];
    for (var i = 0; i < prefs.length && !lang; i++) {
      var base = String(prefs[i]).toLowerCase().split("-")[0];
      if (base === "iw") base = "he";
      if (locales.indexOf(base) >= 0) lang = base;
    }
  }
  lang = lang || ${JSON.stringify(defaultLocale)};
  var html = document.documentElement;
  html.lang = lang;
  html.dir = ${JSON.stringify(rtlLocales)}.indexOf(lang) >= 0 ? "rtl" : "ltr";
  html.setAttribute("data-lang", lang);
  var label = document.querySelector("[data-label-" + lang + "]");
  if (label) { label.setAttribute("aria-label", label.getAttribute("data-label-" + lang)); label.title = label.getAttribute("data-label-" + lang); }
})();
`;
}
