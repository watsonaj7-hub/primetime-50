"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { ZodType } from "zod";
import { createClient } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/button";
import { dayLink, type SavedWeek } from "@/lib/saved-week";

export function PausedLinks({owner, plan}:{owner:string;plan?:SavedWeek|null}) {
  const [links,setLinks]=useState<{slot:string;plan_id:string|null}[]>([]);
  useEffect(()=>{
    let active=true;
    void createClient().from("paused_sessions").select("slot,plan_id").eq("user_id",owner)
      .then(({data})=>{if(active)setLinks(data??[])});
    return ()=>{active=false};
  },[owner]);
  return <>{links.map(({slot,plan_id})=>{
    if(plan_id && (plan_id!==plan?.id || plan.completed.includes(slot)))return null;
    return <Link key={slot} className="start" href={plan_id?dayLink(plan_id,slot):"/session"}>
      Resume {slot.toLowerCase()==="personal"?"personal":slot} workout
    </Link>;
  })}</>;
}

export function useSessionPause<T extends {elapsed:number; sets:unknown[]}>(
  owner:string|undefined, slot:string, plan:string|null, schema:ZodType<T>,
  capture:()=>T, restore:(snapshot:T)=>void, cancel:()=>void
) {
  const [waiting,setWaiting]=useState(!!owner);
  const [saved,setSaved]=useState<{token:string;value:T}>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    if(!owner)return;
    let active=true;
    async function read(){
      try {
        const {data,error}=await createClient().from("paused_sessions").select("token,snapshot,plan_id")
          .eq("user_id",owner!).eq("slot",slot).maybeSingle();
        if(!active)return;
        if(error)throw error;
        if(data && data.plan_id===plan)setSaved({token:data.token,value:schema.parse(data.snapshot)});
      } catch { if(active)setError("Couldn’t check paused sessions. Reload to try again."); }
      finally { if(active)setWaiting(false); }
    }
    void read();
    return ()=>{active=false};
  },[owner,slot,plan,schema]);
  async function pause(){
    if(busy)return;
    setBusy(true);
    try {
      const value=schema.parse(capture()), token=crypto.randomUUID();
      if(owner){
        const {error}=await createClient().from("paused_sessions").insert({
          user_id:owner,slot,plan_id:plan,token,snapshot:JSON.parse(JSON.stringify(value))
        });
        if(error)throw error;
      }
      setError("");setSaved({token,value});
    } catch {setError("Pause could not be saved. Stay here and check your connection or another open session.");}
    finally {setBusy(false);}
  }
  async function take(discard:boolean){
    if(!saved||busy)return;
    if(discard&&!confirm("Discard this paused session and its notes? It won’t count as complete."))return;
    setBusy(true);
    try {
      if(owner){
        const {error,data}=await createClient().from("paused_sessions").delete()
          .eq("user_id",owner).eq("slot",slot).eq("token",saved.token).select("token").single();
        if(error||!data)throw Error();
      }
      if(discard)cancel();else restore(saved.value);
      setSaved(undefined);setError("");
    }catch {setError("Couldn’t open this pause. Check your connection or whether it was resumed elsewhere.");}
    finally {setBusy(false);}
  }
  const notice=error && <p role="alert" className="text-sm">{error}</p>;
  const panel=waiting?<p role="status">Checking paused sessions…</p>:saved?
    <section className="panel mx-auto max-w-xl space-y-4">
      <p className="kicker">Session paused</p>
      <h1 className="text-2xl font-bold">{slot} workout</h1>
      <p>{Math.floor(saved.value.elapsed/60000)} min active · {saved.value.sets.length} rep sets logged</p>
      <p>{owner?"Saved to your account. You can return from Home.":"Keep this page open to resume."}</p>
      {notice}
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy} onClick={()=>take(false)}>Resume session</Button>
        {owner&& !busy && <Link className="start" href="/">Home</Link>}
        <Button variant="outline" disabled={busy} onClick={()=>take(true)}>Discard session</Button>
      </div>
    </section>:null;
  return {panel,busy,paused:!!saved,button:(disabled:boolean)=><>
    <Button type="button" variant="outline" disabled={disabled||busy} onClick={pause}>
      {busy?"Saving pause…":"Pause session"}
    </Button>{notice}
  </>};
}
