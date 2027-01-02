import { redirect } from "next/navigation";
import { authenticators } from "@/lib/auth/factors";
import { safeNext } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";
import { VerifyForm } from "./verify-form";

export default async function VerifyPage({searchParams}:{searchParams:Promise<{next?:string}>}){
  const client=await createClient();
  const {data:{user}}=await client.auth.getUser();
  if(!user)redirect("/login");
  const next=safeNext((await searchParams).next,"/");
  const check=await client.rpc("pf_session",{action:"check"});
  if(check.data && !check.error)redirect(next);
  if(check.error?.code!=="PT403")redirect("/login?expired=1");
  const factors=authenticators(user).map(f=>f.id);
  return <main className="panel mx-auto mt-12 max-w-md space-y-5">
    <h1 className="text-2xl font-bold">Verify your sign-in</h1>
    <p>Enter the six-digit code from your authenticator app.</p>
    <VerifyForm factors={factors} next={next}/>
  </main>;
}
