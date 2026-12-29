import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { PasswordForm } from "@/components/auth/password-form";

export default async function ForgotPassword({searchParams}:{searchParams:Promise<{error?:string}>}) {
  const {error}=await searchParams;
  return <AppShell showOverview={false}><section className="panel mx-auto max-w-lg">
    <h1 className="text-3xl font-bold">Forgot your password?</h1>
    {error&&<p className="text-destructive" role="alert">That link is invalid, expired or already used. Request a new one and open it in this browser.</p>}
    <p>Enter your account email to request a reset link. Open it on this device in the same browser.</p>
    <PasswordForm mode="request"/>
    <Link className="text-center font-semibold text-accent" href="/login">Back to sign in</Link>
  </section></AppShell>;
}
