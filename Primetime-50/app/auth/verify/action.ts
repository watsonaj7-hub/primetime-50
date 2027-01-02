"use server";
import { redirect } from "next/navigation";
import { authenticators } from "@/lib/auth/factors";
import { signInLanding } from "@/lib/auth/landing";
import { createClient } from "@/lib/supabase/server";
import type { MutationState } from "@/lib/types/mutation";

export async function verifyLogin(_:MutationState,form:FormData):Promise<MutationState>{
  const code=String(form.get("code")??"").trim();
  const failed:MutationState={status:"error",message:"That code couldn’t be verified. Try the next six-digit code."};
  if(!/^\d{6}$/.test(code))return failed;
  let destination:string;
  try{
    const client=await createClient();
    const {data:{user}}=await client.auth.getUser();
    if(!user)return {status:"error",message:"Session expired. Sign in again."};
    const factor=authenticators(user).find(f=>f.id===form.get("factor"));
    if(!factor)return failed;
    const result=await client.auth.mfa.challengeAndVerify({factorId:factor.id,code});
    if(result.error)return result.error.status===429?
      {status:"error",message:"Too many attempts. Please wait before trying again."}:failed;
    const check=await client.rpc("pf_session",{action:"activity"});
    if(check.error)return {status:"error",message:"Please restart sign-in."};
    destination=await signInLanding(client,user.id,form.get("next"));
  }catch{return failed;}
  redirect(destination);
}
