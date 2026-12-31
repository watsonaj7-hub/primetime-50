"use server";

import { requireUser } from "@/lib/auth/require-user";
import { readProfile } from "@/lib/services/profile";
import { readWorkouts } from "@/lib/services/workout";
import { fromProfile } from "@/lib/plan-preferences";
import { decodeHistory } from "@/lib/history/records";
import { comparison } from "@/lib/session";
import { answers } from "@/lib/dashboard";
import { loadWeek } from "./week";
import { z } from "zod";

export async function prepareLog(owner: string, day: string, plan?:string, weekday?:string) {
  const { user, supabase } = await requireUser();
  if (user.id !== owner) throw Error("Account changed");
  if(plan && weekday){
    const current=await loadWeek(owner);
    if(!current || current.id!==plan || current.completed.includes(weekday) || !current.sessions.some(s=>s.day===weekday))
      return {error:"This plan changed. Open Train to view your current week."} as const;
  }
  const profile = await readProfile();
  if (!profile || !fromProfile(profile))
    return {
      error: "Your profile needs review. Refresh the builder.",
    } as const;
  const { data, error } = await supabase
    .from("daily_readiness")
    .select("sleep,energy,soreness,discomfort")
    .match({ user_id: user.id, logged_on: z.string().date().parse(day) })
    .maybeSingle();
  if (error) throw error;
  if (data && answers.parse(data).discomfort)
    return {
      error: "You reported discomfort today. Review your check-in on Home.",
    } as const;
  const history = await readWorkouts(null, true)
    .then((workouts) => comparison(decodeHistory({ workouts })))
    .catch(() => null);
  return { history };
}
