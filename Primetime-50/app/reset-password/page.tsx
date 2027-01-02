import { authenticators } from "@/lib/auth/factors";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { PasswordForm } from "@/components/auth/password-form";
import { recoveryClient } from "@/lib/auth/recovery";

export default async function ResetPassword(){
  const user=await recoveryClient().then(async client=>(await client.auth.getUser()).data.user).catch(()=>null);
  if (!user) redirect("/forgot-password?error=expired");
  return <AppShell showOverview={false}><section className="panel mx-auto max-w-lg">
    <h1 className="text-3xl font-bold">Reset your password</h1>
    <p className="break-all">Choose a new password for {user.email}.</p>
    <PasswordForm mode="reset" needsCode={!!authenticators(user).length}/>
  </section></AppShell>;
}
