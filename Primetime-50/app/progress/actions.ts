"use server";
import { requireUser } from "@/lib/auth/require-user";
import { decodeHistory } from "@/lib/history/records";
import { insights } from "@/lib/history/insights";

// Page by immutable ID. Keep full prescriptions and account data off the chart payload.
export async function loadProgress(owner:string, summaryOnly=false){
  const {supabase,user}=await requireUser();
  if(user.id!==owner)throw Error("Account changed");
  const records:ReturnType<typeof decodeHistory>=[];
  let cursor:string|undefined;
  for(;;){
    let query=supabase.from("workout_logs")
      .select("id,catalogue_version_id,performed_at,completed,completed_at,record_mode,record_timezone,prescription_snapshot,revision,exercise_set_logs!set_log_owner(id,exercise_key,exercise_name,set_number,reps,weight,rpe)")
      .eq("user_id",user.id).eq("completed",true).in("record_mode",["personal","reviewed"])
      .order("id",{ascending:true}).limit(100);
    if(cursor)query=query.gt("id",cursor);
    const {data,error}=await query;
    if(error||!data)throw Error("Workout history unavailable");
    records.push(...decodeHistory({workouts:data}));
    if(data.length<100)break;
    const next=data[data.length-1].id;
    if(next===cursor)throw Error("Could not verify history");
    cursor=next;
  }
  const result=insights(records);
  if(summaryOnly)return {...result,exercises:[],goal:undefined};
  const {data}=await supabase.from("profiles").select("training_days_per_week").eq("user_id",user.id).maybeSingle();
  return {...result,goal:data?.training_days_per_week??undefined};
}
