import { AppShell } from "@/components/app-shell";
import { WeeklyBuilder } from "@/components/weekly-builder";
import { readProfile } from "@/lib/services/profile";
import { profileGear } from "@/lib/weekly-plan";

export const dynamic = "force-dynamic";

export default async function BuilderPage() {
  const profile = await readProfile().catch(() => null);
  const preferences = profile && {
    gear: profileGear(profile.equipment),
    days: profile.training_days_per_week,
    minutes: profile.preferred_session_minutes,
  };
  return (
    <AppShell showOverview={false}>
      <WeeklyBuilder key={JSON.stringify(preferences)} defaults={preferences} />
    </AppShell>
  );
}
