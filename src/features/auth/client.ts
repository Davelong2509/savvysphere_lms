import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/lib/database.types";
import { authConfig, cookieOptions } from "./config";

export async function sessionClient() {
  const settings = authConfig();
  if (!settings) throw new Error("Supabase authentication is not configured");
  const jar = await cookies();
  return createServerClient<Database>(settings.url, settings.key, {
    cookieOptions: cookieOptions(),
    global: { fetch: (input, options) => fetch(input, { ...options, cache: "no-store" }) },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        try {
          for (const { name, value, options } of values) jar.set(name, value, options);
        } catch {
          // Server components read cookies. The request proxy persists refreshed sessions.
        }
      },
    },
  });
}

export function serviceClient() {
  const settings = authConfig();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!settings || !secret) throw new Error("Supabase account administration is not configured");
  return createClient<Database>(settings.url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, options) => fetch(input, { ...options, cache: "no-store" }) },
  });
}
