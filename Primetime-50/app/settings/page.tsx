import { Devices } from "@/components/auth/devices";
import { TwoFactor } from "@/components/auth/two-factor";
import { requireUser } from "@/lib/auth/require-user";
import { authenticators } from "@/lib/auth/factors";
import { PasswordForm } from "@/components/auth/password-form";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ProfileForm } from "@/components/onboarding/profile-form";
import { readProfile } from "@/lib/services/profile";
export default async function SettingsPage() {
  const {user}=await requireUser();
  const profile = await readProfile();
  return <AppShell><div className="mx-auto max-w-3xl"><Link className="mb-4 inline-block font-semibold underline" href="#devices">Devices and security history</Link><Card>
    <CardHeader><h1 className="text-3xl font-bold">Settings</h1><p className="text-muted-foreground">Profile, goals, equipment, training and health preferences.</p></CardHeader>
    <CardContent>{profile ? <ProfileForm profile={profile} /> : <p>Your profile is incomplete. <Link href="/onboarding" className="font-semibold text-primary">Complete onboarding</Link> to save your preferences.</p>}</CardContent>
  </Card><Devices/><TwoFactor factorId={authenticators(user)[0]?.id}/><section className="panel mt-5 space-y-2"><h2>Activity trackers</h2><Link className="font-semibold text-accent underline" href="/progress?view=steps#trackers">Connect Apple Health or Android Health Connect</Link></section><section className="panel mt-5"><h2>Change password</h2><PasswordForm mode="change"/></section></div></AppShell>;
}
