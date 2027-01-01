import { loadWeek } from "@/app/builder/week";
import { supabaseConfig } from "@/lib/config/public";
import { AppShell } from "@/components/app-shell";
import { Dashboard } from "@/components/dashboard";
import { requireUser } from "@/lib/auth/require-user";
import { readProfile } from "@/lib/services/profile";
import { loadProgress } from "@/app/progress/actions";

export const dynamic = "force-dynamic";

export default async function Home() {
  const identity = supabaseConfig() ? await requireUser().catch(()=>null) : null;
  const [profile, activity, plan] = identity ? await Promise.all([
    readProfile().then(p=>p && ({
      name:p.display_name, goal:p.primary_goal.replaceAll("_"," "), days:p.training_days_per_week,
      minutes:p.preferred_session_minutes, location:p.training_location, kg:p.weight_kg,
    })).catch(()=>undefined),
    loadProgress(identity.user.id,true).then(result=>result.days).catch(()=>null),
    loadWeek(identity.user.id).catch(()=>undefined),
  ]) : [null, null, null];
  return <AppShell><Dashboard key={identity?.user.id??"guest"} owner={identity?.user.id}
    profile={profile} activity={activity} plan={plan}/></AppShell>;
}
