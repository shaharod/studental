// PWA_PATHS.notSavedScript: the "‹ Back" button of the "Not Saved on This Device Yet" page.
// A separate file (not an inline handler) so the static pages' security policy allows it.
import { APP_ROUTES } from "@/lib/app-routes";

export const dynamic = "force-static";

export function GET() {
  const script = `document.getElementById("back").addEventListener("click", function () {
  if (history.length > 1) history.back();
  else location.href = ${JSON.stringify(APP_ROUTES.home)};
});
`;
  return new Response(script, { headers: { "Content-Type": "application/javascript; charset=utf-8" } });
}
