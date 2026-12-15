/**
 * The ADMIN database client. It uses the secret key, which bypasses all
 * row-level security, so it is only allowed for a few narrow server jobs
 * (login lockout now; public booking and purge later).
 *
 * `import "server-only"` makes the build fail if any browser code imports this file.
 */
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "@/lib/zod";
import { publicEnv } from "@/lib/env-public";

const secretKey = z.string().min(1).parse(process.env.SUPABASE_SECRET_KEY);

export function createAdminClient() {
  return createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
