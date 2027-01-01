import { sessionCookies, sessionOptions } from "@/lib/supabase/session-cookie";
import { type SupabaseClient } from "@supabase/supabase-js";
import { type Database } from "@/lib/db/database.types";
import { createBrowserClient, parseCookieHeader, serializeCookieHeader, type SetAllCookies } from "@supabase/ssr";
import { supabaseConfig } from "@/lib/config/public";

export function createClient() {
  const config = supabaseConfig();
  if (!config) throw new Error("Account services are not configured.");
// SSR 0.6 uses the SDK's older generic signature. Its runtime factory still
  // constructs a public-schema client; expose the current typed SDK contract here.
  return createBrowserClient(
    config.url,
    config.key,
    {
      cookieOptions: sessionCookies(config.url),
      cookies: {
        getAll: () => typeof document === "undefined" ? [] :
          parseCookieHeader(document.cookie).map(({name,value}) => ({name,value:value ?? ""})),
        setAll: ((changes) => {
          for (const {name, value, options} of changes) {
            document.cookie = serializeCookieHeader(name, value, sessionOptions(options, value));
          }
        }) satisfies SetAllCookies,
      },
    }
  ) as SupabaseClient<Database>;
}
