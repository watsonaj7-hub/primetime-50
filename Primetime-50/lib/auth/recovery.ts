import "server-only";
import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { supabaseConfig } from "@/lib/config/public";

const name = "pf-recovery";
export function recoveryOrigin() {
  const origin = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "");
  if (origin.protocol !== "https:" && !(origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname))) {
    throw new Error("Invalid account origin");
  }
  return origin.origin;
}

// Password recovery has its own PKCE verifier and short-lived, server-only
// session. Never use the general sign-in session as proof of recovery.
export async function recoveryClient() {
  const jar = await cookies();
  const config = supabaseConfig();
  if (!config) throw new Error("Account services unavailable");
  return createServerClient(config.url, config.key, {
    cookieOptions: { name },
    cookies: {
      getAll: () => jar.getAll().filter(c => c.name.startsWith(name)),
      setAll: (changes: {name:string;value:string;options:CookieOptions}[]) => {
        for (const { name: key, value, options } of changes) {
          jar.set(key, value, {
            ...options, httpOnly: true, sameSite: "lax", path: "/",
            secure: recoveryOrigin().startsWith("https:"),
            maxAge: !value || options.maxAge === 0 ? 0 : key.includes("code-verifier") ? 3600 : 900,
          });
        }
      }
    }
  });
}

export async function clearRecovery() {
  const jar = await cookies();
  for (const cookie of jar.getAll()) {
    if (cookie.name.startsWith(name)) jar.delete(cookie.name);
  }
}
