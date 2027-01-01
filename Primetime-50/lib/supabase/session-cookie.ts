import type { CookieOptions } from "@supabase/ssr";

// Use a fresh namespace so older persistent tokens cannot resume a session,
// including on API requests that don't pass through the page middleware.
export function legacyName(url: string) {
  return "sb-" + new URL(url).hostname.split(".")[0] + "-auth-token";
}

export function sessionCookies(url: string) {
  return { name: legacyName(url) + "-session" };
}

// The SSR SDK adds its own Max-Age after merging cookieOptions. Enforce
// browser lifetime at the final write, keeping logout and chunk deletions.
export function sessionOptions(options: CookieOptions, value: string): CookieOptions {
  const result = { ...options, path: "/", sameSite: "lax" as const, secure: true };
  delete result.expires;
  if (!value || (options.maxAge !== undefined && options.maxAge <= 0)) {
    result.maxAge = 0;
  } else {
    delete result.maxAge;
  }
  return result;
}
