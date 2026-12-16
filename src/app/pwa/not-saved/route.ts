// PWA_PATHS.notSaved. Offline, an app page (a patient, a course, a main page) that has no saved copy
// on this device: shown by the service worker in the app's look, with "‹ Back" and Home.
// Plain HTML, no data. Pages outside the app (login, settings) keep the offline page.
import { appConfig } from "@/config/app.config";
import { APP_ROUTES } from "@/lib/app-routes";
import { PWA_PATHS } from "@/lib/pwa/paths";

// Made once at build time (the same for everyone; no user data).
export const dynamic = "force-static";

export function GET() {
  const { name, themeColor } = appConfig.pwa;
  // Black / white / grey, like the app (zinc greys, rounded buttons with a thin frame).
  const html = `<!doctype html>
<html lang="${appConfig.i18n.defaultLocale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${name}: Not Saved on This Device Yet</title>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Arial, sans-serif;
         background: ${themeColor.light}; color: #18181b; }
  main { max-width: 64rem; margin: 0 auto; padding: 1rem; display: flex; flex-direction: column; gap: 1.25rem; }
  .back { align-self: flex-start; font: inherit; font-size: .875rem; color: #52525b; background: none;
          border: 0; padding: 0; cursor: pointer; }
  .bar { margin: 0; border-radius: .375rem; background: #f4f4f5; padding: .375rem .75rem; text-align: center;
         font-size: .875rem; color: #52525b; }
  h1 { margin: 0; font-size: 1.25rem; font-weight: 600; }
  p { margin: 0; color: #52525b; line-height: 1.5; }
  .home { align-self: flex-start; padding: .6rem 1.2rem; border-radius: .5rem; border: 1px solid #d4d4d8;
          color: inherit; text-decoration: none; }
  @media (prefers-color-scheme: dark) {
    body { background: ${themeColor.dark}; color: #f4f4f5; }
    .back, p, .bar { color: #d4d4d8; }
    .bar { background: #27272a; }
    .home { border-color: #3f3f46; }
  }
</style>
</head>
<body>
<main>
  <p class="bar" role="status">Offline</p>
  <button type="button" class="back" id="back">‹ Back</button>
  <h1>Not Saved on This Device Yet</h1>
  <p>This page wasn't kept on this device. It will be once you open it with internet.</p>
  <a class="home" href="${APP_ROUTES.home}">Home</a>
</main>
<script src="${PWA_PATHS.notSavedScript}"></script>
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
