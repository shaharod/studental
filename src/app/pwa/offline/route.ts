// The page shown when the installed app is opened with no internet. Plain HTML, no data.
import { appConfig } from "@/config/app.config";

// Made once at build time (the same for everyone; no user data).
export const dynamic = "force-static";

export function GET() {
  const { name, themeColor } = appConfig.pwa;
  const html = `<!doctype html>
<html lang="${appConfig.i18n.defaultLocale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${name}: offline</title>
<style>
  body { margin: 0; min-height: 100dvh; display: flex; align-items: center; justify-content: center;
         font-family: system-ui, -apple-system, "Segoe UI", Arial, sans-serif;
         background: ${themeColor.light}; color: #171717; text-align: center; padding: 1.5rem; }
  @media (prefers-color-scheme: dark) { body { background: ${themeColor.dark}; color: #ededed; } }
  button { margin-top: 1rem; font: inherit; padding: .6rem 1.2rem; border-radius: .5rem;
           border: 1px solid #a1a1aa; background: transparent; color: inherit; }
</style>
</head>
<body>
<main>
  <h1>No internet connection</h1>
  <p>${name} needs the internet to show your calendar.<br>Check your connection and try again.</p>
  <button onclick="location.reload()">Try again</button>
</main>
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
