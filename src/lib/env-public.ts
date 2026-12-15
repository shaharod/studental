/**
 * Public environment values: safe to use anywhere, including the browser.
 * Next.js only exposes variables starting with NEXT_PUBLIC_ to the browser,
 * and only when written out in full like below (not via process.env[name]).
 */
import { z } from "@/lib/zod";

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export const publicEnv = schema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
});
