// PWA_PATHS.ping. "Is the server there?" A tiny answer with no login and no data, checked by the connection
// state (src/components/offline/connection.tsx) to tell "offline / server down" from "online".
export const dynamic = "force-dynamic";

export function GET() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store, max-age=0" } });
}
