// POST /api/push/renew (N1): the service worker's "pushsubscriptionchange": the browser replaced
// this device's push subscription. Body: { oldEndpoint, subscription } (subscription = toJSON()).
// Needs the login cookie (the service worker sends it); only same-site requests are accepted.
import { pushEndpointSchema } from "@/lib/push/endpoint";
import { z } from "@/lib/zod";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const endpoint = pushEndpointSchema;
const body = z.object({
  oldEndpoint: z.url().startsWith("https://").max(2000).nullable(), // the old one is only removed
  subscription: z.object({
    endpoint,
    keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
  }),
});

export async function POST(request: Request) {
  // Only the app itself (the service worker runs on our own address).
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return new Response(null, { status: 403 });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return new Response(null, { status: 401 });

  const { oldEndpoint, subscription: s } = parsed.data;
  const { error } = await supabase.rpc("renew_push_subscription", {
    p_old_endpoint: oldEndpoint,
    p_endpoint: s.endpoint,
    p_p256dh: s.keys.p256dh,
    p_auth: s.keys.auth,
  });
  return new Response(null, { status: error ? 500 : 204 });
}
