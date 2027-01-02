"use client";
import {Steps} from "./steps";
import {HomeNutrition} from "./nutrition-summary";
import { useState,useEffect } from "react";
import {dayLink,nextDay,type SavedWeek} from "@/lib/saved-week";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, BookOpen, HeartPulse, ChartNoAxesColumn, Utensils, UserRound, Ruler, Timer, Dumbbell, Check, Play, Sparkles } from "lucide-react";
import { HomeProgress } from "./history/performance";
import type { TrainingDay } from "@/lib/history/insights";
import { dayKey, weekSummary } from "@/lib/dashboard";
import { CheckIn } from "./check-in";
import { PausedLinks } from "./session-pause";

type Profile={name:string;goal:string;days:number;minutes:number;location:string;kg:number};
const actions=[
  ["/builder","Plan my week",CalendarDays],["/library","Exercise library",BookOpen],
  ["/nutrition","Log nutrition",Utensils],["/progress","Workout history",ChartNoAxesColumn],
  ["/progress?view=body","Body measurements",Ruler],["/workout","Reviewed workouts",Dumbbell],["/coach","Coach",Sparkles]
] as const;

export function Dashboard({owner,profile,activity,plan}:{plan?:SavedWeek|null;owner?:string;profile:Profile|null|undefined;activity:TrainingDay[]|null}) {
  const [now,setNow]=useState<Date|null>(null);
  useEffect(()=>{
    const tick=()=>setNow(new Date());
    tick();
    const id=setInterval(tick,60000);
    window.addEventListener("focus",tick);
    return ()=>{clearInterval(id);window.removeEventListener("focus",tick)};
  },[]);
  const day=now&&dayKey(now);
  const week=now&&activity&&weekSummary(now,activity);
  const next=plan&&nextDay(plan);
  const greeting=now?now.getHours()<12?"Good morning":now.getHours()<18?"Good afternoon":"Good evening":"Welcome";
  const target=profile?.days;
  const pct=week&&target?Math.min(100,Math.round(100*week.active.size/target)):0;
  return <div className="dashboard">
    <div className="welcome">
      <div><p className="kicker">{now?.toLocaleDateString("en-AU",{weekday:"long",day:"numeric",month:"long"})??"PrimeFit 50+"}</p>
        <h1>{greeting}{profile?", "+profile.name.split(" ")[0]:""}<em>.</em></h1>
      </div>
      {profile?<Link href="/settings" className="summary"><UserRound size={18}/><span className="capitalize">{profile.goal}</span> · {profile.kg} kg <ArrowUpRight size={16}/></Link>:
        profile===undefined?<span>Profile unavailable</span>:<Link className="summary" href={owner?"/onboarding":"/register"}>{owner?"Complete profile":"Create account"} <ArrowUpRight size={17}/></Link>}
    </div>
    <div className="dash-grid">
      <section className="training-hero">
        {owner && <PausedLinks key={owner} owner={owner} plan={plan} />}
        {plan ? <>
          <p className="kicker"><span/>My weekly plan · {plan.completed.length}/{plan.sessions.length} complete</p>
          <h2>{next?next.day:"Week complete"}</h2>
          {next&&<p>{next.slots.length} exercises · {next.slots.reduce((sum,s)=>sum+s.minutes,0)} min</p>}
          <div className="flex flex-wrap items-center gap-4">
            <Link className="start" href={next?dayLink(plan.id,next.day):"/builder"}><Play size={16}/>{next?"Start next workout":"Build another week"}</Link>
            <Link href="/workout" className="font-bold underline">View my week</Link>
            <Link href="/session" className="font-bold underline">Build my own workout</Link>
          </div>
        </> : <>
        <p className="kicker"><span/>Today’s training</p>
        <h2>{profile?"Personal":"Your next"}<br/>workout</h2>
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          {profile?<><Timer size={17}/>{profile.minutes} min preferred · {profile.location==="both"?"Home or gym":profile.location==="gym"?"Gym":"Home"}</>:"Strength · Functional · HIIT"}
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link className="start" href="/session"><Play size={16} fill="currentColor"/>Start workout</Link>
          <Link href="/builder" className="flex items-center gap-2 py-2 text-sm font-bold">Build a plan <ArrowRight size={16}/></Link>
        </div>
        {owner && plan===undefined && <p>Weekly plan unavailable. Try refreshing.</p>}</>}
      </section>
      <section className="panel weekly">
        <h2><ChartNoAxesColumn/>This week</h2>
        {!owner?<><p className="text-muted-foreground">Sign in to track your workouts, see your weekly totals and follow your training goal.</p>
          <Link className="start" href="/login?next=/">Sign in to track <ArrowRight size={18}/></Link></>:
          !week?<p>{!activity?"Workout history unavailable. Try refreshing.":"Loading workouts…"}</p>:<>
          <div className="flex items-center gap-5">
            <div className="week-ring" style={{background:"conic-gradient(hsl(var(--accent)) "+pct+"%, hsl(var(--muted)) 0)"}}><strong>{target?pct+"%":week.active.size}</strong></div>
            <div><p className="text-lg font-bold">{week.active.size}{target?" of "+target:""} training days</p><p className="text-sm text-muted-foreground">{target?"Weekly goal":"Complete your profile to set a goal"}</p></div>
          </div>
          <div className="weekdays">{week.days.map((d,i)=><div key={d} aria-current={d===day?"date":undefined}>
            {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][i]}
            {week.active.has(d)?<b aria-label="Trained"><Check size={16}/></b>:<span>{Number(d.slice(-2))}</span>}
          </div>)}</div>
          <div className="totals">{[["Workouts",week.workouts],["Sets",week.sets],["Reps",week.reps]].map(([label,n])=><div key={label}><strong>{n}</strong>{label}</div>)}</div>

        </>}
      </section>
      {owner && now && activity && <HomeProgress days={activity} today={now}/>}
      {owner&&day&&<Steps compact key={owner+day} owner={owner}/>}
      {owner&&day&&<HomeNutrition key={owner+day} owner={owner} day={day}/> }
      <section className="panel shortcuts"><h2><ArrowUpRight/>Quick actions</h2>
        <div>{actions.map(([url,label,Icon])=><Link href={plan&&url==="/builder"?"/workout":url} key={url}><Icon size={21}/>{plan&&url==="/builder"?"My weekly plan":label}<ArrowUpRight size={17}/></Link>)}</div>
      </section>
      {owner&&day?<CheckIn key={day} day={day} owner={owner}/>:<section className="panel"><h2><HeartPulse/>Daily check-in</h2>
        <p className="text-muted-foreground">Record sleep, energy, soreness and discomfort before your session.</p>
        {!owner&&<Link href="/login?next=/" className="inline-flex items-center gap-2 font-bold text-accent">Sign in to check in <ArrowRight size={18}/></Link>}</section>}
    </div>
  </div>;
}
