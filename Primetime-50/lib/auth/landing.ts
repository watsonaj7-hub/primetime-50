import type { createClient } from "@/lib/supabase/server";
import { safeNext } from "./redirect";

// Use the newly signed-in client, including during the email callback before
// the session cookies have reached the browser.
export async function signInLanding(
  client: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  requested: unknown,
) {
  try {
    const { data, error } = await client.from("profiles")
      .select("onboarding_completed_at").eq("user_id", userId).maybeSingle();
    // Home handles a temporary profile outage without restarting setup.
    if (error?.code==="PT403") return "/auth/verify?next="+encodeURIComponent(safeNext(requested,"/"));
    if (error) return "/";
    if (!data?.onboarding_completed_at) return "/onboarding";
    const next = safeNext(requested, "/");
    return next === "/onboarding" ? "/" : next;
  } catch {
    return "/";
  }
}
