"use server";
import { requireUser } from "@/lib/auth/require-user";
import { readProfile } from "@/lib/services/profile";
import { fromProfile } from "@/lib/plan-preferences";
import { packWeek, unpackWeek, type SavedWeek } from "@/lib/saved-week";
import { revalidatePath } from "next/cache";

export async function loadWeek(owner:string):Promise<SavedWeek|null> {
  const {user,supabase}=await requireUser();
  if(user.id!==owner) throw Error("Account changed");
  const {data,error}=await supabase.from("training_weeks").select("plan_id,sessions,completed").eq("user_id",user.id).maybeSingle();
  if(error) throw Error("Week unavailable");
  if(!data)return null;
  const sessions=unpackWeek(data.sessions);
  return {id:data.plan_id,sessions,completed:data.completed.filter(day=>sessions.some(s=>s.day===day))};
}

export async function saveWeek(owner:string,input:unknown,current?:string) {
  const {user,supabase}=await requireUser();
  if(user.id!==owner) throw Error("Account changed");
  const profile=await readProfile();
  if(!profile || !fromProfile(profile)) throw Error("Review your profile");
  const sessions=packWeek(unpackWeek(input));
  const plan_id=crypto.randomUUID();
  const query=supabase.from("training_weeks");
  const result=current
    ? query.update({sessions,plan_id}).eq("user_id",user.id).eq("plan_id",current)
    : query.upsert({user_id:user.id,plan_id,sessions,completed:[]},{onConflict:"user_id"});
  const {data,error}=await result.select("plan_id,completed").single();
  if(error||!data)throw Error("Week not saved");
  revalidatePath("/");
  revalidatePath("/workout");
  return {id:data.plan_id,completed:data.completed};
}

export async function finishDay(owner:string,plan:string,weekday:string){
  const {user,supabase}=await requireUser();
  if(user.id!==owner) return false;
  const {data,error}=await supabase.rpc("finish_training_day",{plan,weekday});
  if(error||!data)return false;
  revalidatePath("/");
  revalidatePath("/workout");
  return true;
}
