import "server-only";
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/lib/config/public";

// Never send an email address, password or IP address to the counter.
export async function loginAttempt(email:string, succeeded=false) {
  const config=supabaseConfig();
  const key=process.env.VERCEL_ENV==="production"
    ? process.env.PRIMETIME50_PRODUCTION_SUPABASE_SERVICE_ROLE_KEY
    : process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!config || !key) throw Error("Sign-in protection unavailable");
  const subject_hash=createHmac("sha256",key).update("pf-login-v1\0"+email.trim().toLowerCase()).digest("hex");
  const client=createClient(config.url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await client.rpc("pf_login_attempt",{subject_hash,succeeded});
  if (error || typeof data!=="boolean")throw Error("Sign-in protection unavailable");
  return data;
}
export const cooldown="Too many sign-in attempts. Wait 15 minutes before trying again, or request a magic link.";
