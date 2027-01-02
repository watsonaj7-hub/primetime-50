"use server";
import { passwordIssue } from "@/lib/auth/password-policy";
import { authenticators } from "@/lib/auth/factors";
import { loginAttempt, cooldown } from "@/lib/auth/login-limit";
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
  if (typeof password !== "string" || password.length < 15 || password.length > 128)
    return failure("Use between 15 and 128 characters.");
  if (password !== form.get("confirmation")) return failure("The new passwords don’t match.");
  const issue=passwordIssue(password);
  if(issue)return failure(issue);
  try {
    const app = await createClient();
    let auth;
    if (mode === "change") {
      const current = form.get("current");
      if (typeof current !== "string" || !current || current.length > 128) return failure("Enter your current password.");
      const {data:{user},error} = await app.auth.getUser();
      const config = supabaseConfig();
      if (error || !user?.email || !config) return failure("Please sign in again.");
      if(passwordIssue(password,user.email))return failure("Choose a password without your email address.");
      const check=await app.rpc("pf_session",{action:"check"});
      if(check.error || !check.data)return failure("Please sign in again.");
      if(!await loginAttempt(user.email))return failure(cooldown);
      const temporary = temporaryClient(config.url,config.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}).auth;
      const verified = await temporary.signInWithPassword({email:user.email,password:current});
      if (verified.error || verified.data.user?.id !== user.id) return failure("Couldn’t verify your current password. Check it and try again.");
      await temporary.signOut({scope:"local"}).catch(()=>{});
      await loginAttempt(user.email,true).catch(()=>{});
      auth=app.auth;
    } else if (mode === "reset") {
      auth = (await recoveryClient()).auth;
      const {data,error} = await auth.getUser();
      if (error || !data.user) return failure(expired);
      if(passwordIssue(password,data.user.email))return failure("Choose a password without your email address.");
      const factor=authenticators(data.user)[0];
      if(factor){
        const code=String(form.get("code")??"");
        if(!/^\d{6}$/.test(code) || (await auth.mfa.challengeAndVerify({factorId:factor.id,code})).error)
          return failure("Check your authenticator code and try again.");
      }
    } else return failure(expired);
    const {error} = await auth.updateUser({password,...(mode==="change"?{current_password:String(form.get("current"))}:{})});
    if (error) {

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
