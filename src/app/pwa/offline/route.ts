// The page shown when the installed app is opened with no internet. Plain HTML, no data.
import { appConfig } from "@/config/app.config";
import { PLAIN_PAGE_CSS } from "@/lib/pwa/plain-page";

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
<style>${PLAIN_PAGE_CSS}
  body { display: flex; align-items: center; justify-content: center; padding: 1rem; }
  main { width: 100%; max-width: 24rem; text-align: center; }
</style>
</head>
<body>
<main class="card">
  <h1>No Internet Connection</h1>
  <p>${name} needs the internet to show your calendar.<br>Check your connection and try again.</p>
  <button class="main-button" onclick="location.reload()">Try again</button>
</main>
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
