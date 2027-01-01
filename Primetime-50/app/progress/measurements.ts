"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { blank, type Reading, type Values, valuesSchema, weight } from "@/lib/measurements";

const columns="measured_on,updated_at,weight_kg,waist_cm,body_fat_percent,chest_cm,hips_cm,arm_cm,thigh_cm";
async function account(owner:string){
  const {user,supabase}=await requireUser();
  if(user.id!==owner)throw Error("Account changed");
  return supabase;
}
export async function readMeasurements(owner:string){
  const db=await account(owner);
  const [profile,goal]=await Promise.all([
    db.from("profiles").select("unit_system").eq("user_id",owner).maybeSingle(),
    db.from("weight_targets").select("target_kg").eq("user_id",owner).maybeSingle()
  ]);
  if(profile.error||goal.error)throw Error("Account data unavailable");
  const rows:Reading[]=[];
  for(;;){
    let query=db.from("body_metrics").select(columns).eq("user_id",owner).order("measured_on").limit(200);
    if(rows.length)query=query.gt("measured_on",rows[rows.length-1].measured_on);
    const {data,error}=await query;
    if(error||!data)throw Error("Measurements unavailable");
    rows.push(...data);
    if(data.length<200)break;
  }
  return {rows,imperial:profile.data?.unit_system==="imperial",target:goal.data?.target_kg??null};
}

export async function storeTarget(owner:string,input:number|null){
  const db=await account(owner);
  const result=input===null?await db.from("weight_targets").delete().eq("user_id",owner)
    :await db.from("weight_targets").upsert({user_id:owner,target_kg:weight.parse(input)});
  return !result.error;
}

export async function storeReading(owner:string,date:string,revision:string|null,input:Values|null){
  const db=await account(owner);
  // Allow the current local date even when it is already tomorrow in UTC+14.
  const latest=new Date(Date.now()+14*3600000).toISOString().slice(0,10);
  if(!z.string().date().safeParse(date).success||date<"1900-01-01"||date>latest)return null;
  if(!input&&!revision)return null;
  const values=input===null?blank:valuesSchema.parse(input);
  // Clear only the measurements we own. Other features can share this dated row.
  const query=revision
    ? db.from("body_metrics").update(values).eq("user_id",owner).eq("measured_on",date).eq("updated_at",revision)
    : db.from("body_metrics").insert({...values,user_id:owner,measured_on:date});
  const {data,error}=await query.select(columns).single();
  return error?null:data;
}
