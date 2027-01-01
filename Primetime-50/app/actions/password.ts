"use server";
import { redirect } from "next/navigation";
import { createClient as temporaryClient } from "@supabase/supabase-js";
import { z } from "zod";
import { clearRecovery, recoveryClient, recoveryOrigin } from "@/lib/auth/recovery";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfig } from "@/lib/config/public";
import type { MutationState } from "@/lib/types/mutation";

const failure = (message:string):MutationState => ({status:"error",message});
const offline = "Account services are unavailable. Please try again later.";
const expired = "Your reset link is invalid or expired. Request a new link.";
const sent:MutationState = {status:"success",message:"If an account exists for that email, check your inbox and junk folder. Open the latest link in this browser."};

export async function requestReset(_:MutationState, form:FormData):Promise<MutationState> {
  const email = z.string().trim().email().max(254).safeParse(form.get("email"));
  if (!email.success) return failure("Enter a valid email address.");
  try {
    const client = await recoveryClient();
    const {error} = await client.auth.resetPasswordForEmail(email.data,{
      redirectTo: recoveryOrigin()+"/auth/recover"
    });
    if (error?.status === 429) return failure("We’ve reached the email limit for password resets. Please try again in an hour.");
    if (error && (!error.status || error.status >= 500)) return failure(offline);
    return sent;
  } catch { return failure(offline); }
}

export async function setPassword(mode:"reset"|"change", _:MutationState, form:FormData):Promise<MutationState> {
  const password = form.get("password");
  if (typeof password !== "string" || password.length < 12 || password.length > 128)
    return failure("Use between 12 and 128 characters.");
  if (password !== form.get("confirmation")) return failure("The new passwords don’t match.");
  try {
    const app = await createClient();
    let auth;
    if (mode === "change") {
      const current = form.get("current");
      if (typeof current !== "string" || !current || current.length > 128) return failure("Enter your current password.");
      const {data:{user},error} = await app.auth.getUser();
      const config = supabaseConfig();
      if (error || !user?.email || !config) return failure("Please sign in again.");
      auth = temporaryClient(config.url,config.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}).auth;
      const verified = await auth.signInWithPassword({email:user.email,password:current});
      if (verified.error || verified.data.user?.id !== user.id) return failure("Couldn’t verify your current password. Check it and try again.");
    } else if (mode === "reset") {
      auth = (await recoveryClient()).auth;
      const {data,error} = await auth.getUser();
      if (error || !data.user) return failure(expired);
    } else return failure(expired);
    const {error} = await auth.updateUser({password,...(mode==="change"?{current_password:String(form.get("current"))}:{})});
    if (error) {
      if (mode==="change") await auth.signOut({scope:"local"}).catch(()=>{});
      if (error.code==="same_password") return failure("Choose a different password from your current one.");
      if (error.code==="weak_password") return failure("Choose a stronger password with a mix of letters, numbers and symbols.");
      return failure("Password update failed. Please try again or request a new reset link.");
    }
    await auth.signOut({scope:"global"}).catch(()=>{});
    await app.auth.signOut({scope:"local"}).catch(()=>{});
    await clearRecovery();
  } catch {return failure(offline);}
  redirect("/login?password=updated");
}
