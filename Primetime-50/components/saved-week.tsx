"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { nextDay, dayLink, type SavedWeek } from "@/lib/saved-week";
import { draftExample } from "@/lib/draft-examples";
import { prepareLog } from "@/app/builder/actions";
import { dayKey } from "@/lib/dashboard";
import { PlannedSession } from "./planned-session";

export function WeekOverview({plan}:{plan:SavedWeek}) {
  const next=nextDay(plan);
  return <section className="panel mb-5 space-y-4">
    <p className="kicker">My weekly plan</p>
    <h1 className="text-2xl font-bold">{next?"Next workout · "+next.day:"Week complete"}</h1>
    <p>{plan.completed.length} of {plan.sessions.length} workouts complete</p>
    {next ? <Link className="start" href={dayLink(plan.id,next.day)}>Start next workout</Link> :
      <Link className="start" href="/builder">Build another week</Link>}
    <div className="grid gap-3 md:grid-cols-2">
    {plan.sessions.map(({day,slots})=>{
      const done=plan.completed.includes(day);
      return <article key={day} className={"rounded-xl border p-4 "+(day===next?.day?"border-primary":"")}>
        <h2 className="flex flex-wrap justify-between gap-2 text-lg font-bold">{day} <span>{slots.reduce((sum,s)=>sum+s.minutes,0)} min</span></h2>
        <ul className="my-3 divide-y">{slots.map(slot=><li className="py-2" key={slot.move.id}>
          <strong>{slot.move.name}</strong><p className="text-sm text-muted-foreground">{slot.style} · {draftExample(slot)}</p>
        </li>)}</ul>
        {done?<strong className="text-primary">✓ Completed</strong>:
          <Link className="inline-block py-2 font-bold underline" href={dayLink(plan.id,day)}>Start {day}’s workout</Link>}
      </article>;
    })}
    </div>
    <p className="text-sm">Sample targets for review. Building another week replaces this plan and keeps your workout history.</p>
  </section>;
}

export function OpenDay({owner,week,day}:{owner:string;week:SavedWeek;day:string}){
  const router=useRouter();
  const [initial]=useState(week);
  const [ready,setReady]=useState<Awaited<ReturnType<typeof prepareLog>> | {error:string;history?:undefined}>();
  const selected=initial.sessions.find(s=>s.day===day);
  const canStart=!!selected&&!initial.completed.includes(day);
  useEffect(()=>{
    if(!canStart)return;
    let active=true;
    prepareLog(owner,dayKey(new Date()),initial.id,day)
      .catch(()=>({error:"Couldn’t verify your saved workout. Return to Train and try again."}))
      .then(result=>{if(active)setReady(result)});
    return ()=>{active=false};
  },[owner,initial.id,day,canStart]);
  if(!selected||!canStart||ready?.error)return <section className="panel">
    <p role="alert">{ready?.error||"This workout has already been completed or is unavailable."}</p>
    <Link href="/workout" className="start">View my week</Link></section>;
  if(!ready)return <p role="status">Checking your workout and daily check-in…</p>;
  return <PlannedSession owner={owner} plan={selected} savedWeek={initial}
    history={ready.history?.best??null} previous={ready.history?.previous}
    onBack={()=>router.replace("/workout")}/>;
}
