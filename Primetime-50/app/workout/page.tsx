import { loadWeek } from "@/app/builder/week";
import { WeekOverview, OpenDay } from "@/components/saved-week";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { WorkoutExperience } from "@/components/workout/workout-experience";
import { requireUser } from "@/lib/auth/require-user";

export default async function WorkoutPage({ searchParams }: { searchParams: Promise<{ id?: string; plan?:string; day?:string; catalogue?:string }> }) {
  const { user } = await requireUser();
  const { id,plan,day,catalogue } = await searchParams;
  const week=id||catalogue?null:await loadWeek(user.id).catch(()=>undefined);
  if(plan && day && week?.id===plan) return <AppShell showOverview={false}>
    <OpenDay key={user.id+plan+day} owner={user.id} week={week} day={day}/>
  </AppShell>;
  return <AppShell>
    {week===undefined && <p role="alert">Weekly plan unavailable. Refresh to try again.</p>}
    {week && <WeekOverview plan={week}/>}
    <Link className="mb-4 mr-3 inline-block rounded-lg bg-primary px-4 py-3 font-bold text-primary-foreground" href="/session">Build my own workout</Link><Link className="mb-4 inline-block rounded-lg bg-primary px-4 py-3 font-bold text-primary-foreground" href="/builder">Build a week</Link><WorkoutExperience key={`${user.id}:${id ?? "selection"}`} userId={user.id} /></AppShell>;
}
