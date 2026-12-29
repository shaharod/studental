// PWA_PATHS.notSaved. Offline, an app page (a patient, a course, a main page) that has no saved copy
// on this device: shown by the service worker in the app's look, with a round ‹ (Back) and Home.
// Plain HTML, no data. Pages outside the app (login, settings) keep the offline page.
import { appConfig } from "@/config/app.config";
import { APP_ROUTES } from "@/lib/app-routes";
import { PWA_PATHS } from "@/lib/pwa/paths";
import { getMessages } from "@/lib/i18n/messages";
import { PLAIN_PAGE_CSS, PLAIN_PAGE_LANG_CSS, bothLanguages } from "@/lib/pwa/plain-page";

// Made once at build time (the same for everyone; no user data).
export const dynamic = "force-static";

export function GET() {
  const { name } = appConfig.pwa;
  const back = Object.fromEntries(appConfig.i18n.locales.map((l) => [l, getMessages(l, null).errors.plain.back]));
  const html = `<!doctype html>
<html lang="${appConfig.i18n.defaultLocale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${name}: Not Saved on This Device Yet</title>
<style>${PLAIN_PAGE_CSS}${PLAIN_PAGE_LANG_CSS}
  main { max-width: 42rem; margin: 0 auto; padding: 1rem; display: flex; flex-direction: column; gap: 1rem; }
  .back { width: 2.5rem; height: 2.5rem; padding: 0; border: 0; border-radius: 999px; background: var(--surface); color: var(--ink);
          display: flex; align-items: center; justify-content: center; cursor: pointer;
          box-shadow: 0 1px 2px rgb(0 0 0 / 0.06), 0 2px 8px rgb(0 0 0 / 0.08); }
  .bar { border-radius: 1rem; background: var(--surface); padding: .5rem 1rem; text-align: center; font-size: .8125rem; }
</style>
</head>
<body>
<main>
  <button type="button" class="back" id="back" aria-label="${back.en}" title="${back.en}" ${appConfig.i18n.locales.map((l) => `data-label-${l}="${back[l]}"`).join(" ")}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
  </button>
  <p class="bar" role="status">${bothLanguages((t) => t.offline)}</p>
  <div class="card">
    <h1>${bothLanguages((t) => t.notSavedTitle)}</h1>
    <p>${bothLanguages((t) => t.notSavedBody)}</p>
    <a class="main-button" href="${APP_ROUTES.home}">${bothLanguages((t) => t.home)}</a>
  </div>
</main>
<script src="${PWA_PATHS.notSavedScript}"></script>
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
