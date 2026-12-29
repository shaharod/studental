// PWA_PATHS.notSavedScript: the plain pages' script (both no-internet pages): picks the language
// (plainLangScript) and runs the "‹ Back" button of the "Not Saved on This Device Yet" page.
// A separate file (not an inline handler) so the static pages' security policy allows it.
import { APP_ROUTES } from "@/lib/app-routes";
import { plainLangScript } from "@/lib/pwa/plain-page";

export const dynamic = "force-static";

export function GET() {
  const script = `${plainLangScript()}var back = document.getElementById("back");
if (back) back.addEventListener("click", function () {
  if (history.length > 1) history.back();
  else location.href = ${JSON.stringify(APP_ROUTES.home)};
});
`;
  return new Response(script, { headers: { "Content-Type": "application/javascript; charset=utf-8" } });
}
