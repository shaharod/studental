// The page shown when the installed app is opened with no internet. Plain HTML, no data.
// Both languages inside; the page script picks one (see bothLanguages in src/lib/pwa/plain-page.ts).
import { appConfig } from "@/config/app.config";
import { PWA_PATHS } from "@/lib/pwa/paths";
import { PLAIN_PAGE_CSS, PLAIN_PAGE_LANG_CSS, bothLanguages } from "@/lib/pwa/plain-page";

// Made once at build time (the same for everyone; no user data).
export const dynamic = "force-static";

export function GET() {
  const { name } = appConfig.pwa;
  const html = `<!doctype html>
<html lang="${appConfig.i18n.defaultLocale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${name}: offline</title>
<style>${PLAIN_PAGE_CSS}${PLAIN_PAGE_LANG_CSS}
  body { display: flex; align-items: center; justify-content: center; padding: 1rem; }
  main { width: 100%; max-width: 24rem; text-align: center; }
</style>
</head>
<body>
<main class="card">
  <h1>${bothLanguages((t) => t.offlineTitle)}</h1>
  <p>${bothLanguages((t) => t.offlineBody(name))}</p>
  <button class="main-button" onclick="location.reload()">${bothLanguages((t) => t.tryAgain)}</button>
</main>
<script src="${PWA_PATHS.notSavedScript}"></script>
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
