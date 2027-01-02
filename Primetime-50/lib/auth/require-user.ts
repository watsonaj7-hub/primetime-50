import "server-only";
import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/http/errors";

export async function requireUser() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw new AppError(401, "Please sign in to continue.");
  const status = await supabase.rpc("pf_session", {action:"check"});
  if (status.error?.code==="PT403") throw new AppError(403,"Complete two-factor authentication.");
  if (status.status === 401 || status.error?.code === "PT401") throw new AppError(401, "Please sign in again.");
  if (status.error || !status.data) throw new AppError(503, "Unable to verify session.");
  return { supabase, user };
}
