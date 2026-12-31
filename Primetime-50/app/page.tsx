import { loadWeek } from "@/app/builder/week";
import { supabaseConfig } from "@/lib/config/public";
import { AppShell } from "@/components/app-shell";
import { Dashboard } from "@/components/dashboard";
import { requireUser } from "@/lib/auth/require-user";
import { readProfile } from "@/lib/services/profile";
import { readWorkouts } from "@/lib/services/workout";
import { decodeHistory } from "@/lib/history/records";

export const dynamic = "force-dynamic";

export default async function Home() {
  const identity = supabaseConfig() ? await requireUser().catch(()=>null) : null;
  const [profile, activity, plan] = identity ? await Promise.all([
    readProfile().then(p=>p && ({
      name:p.display_name, goal:p.primary_goal.replaceAll("_"," "), days:p.training_days_per_week,
      minutes:p.preferred_session_minutes, location:p.training_location, kg:p.weight_kg,
    })).catch(()=>undefined),
    readWorkouts(null,true).then(workouts=>decodeHistory({workouts}).map(r=>({
      at:r.performed_at, sets:r.exercise_set_logs.length,
      reps:r.exercise_set_logs.reduce((total,set)=>total+(set.reps??0),0)
    }))).catch(()=>null),
    loadWeek(identity.user.id).catch(()=>undefined),
  ]) : [null, null, null];
  return <AppShell><Dashboard key={identity?.user.id??"guest"} owner={identity?.user.id}
    profile={profile} activity={activity} plan={plan}/></AppShell>;
}
