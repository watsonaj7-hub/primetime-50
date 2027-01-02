"use client";
import { ExerciseSearch } from "@/components/exercise-search";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Trophy, TrendingUp } from "lucide-react";
import { loadProgress } from "@/app/progress/actions";
import { dateLabel, exerciseStats, format, overview, ranges, volume,
  type Best, type Exercise, type Period, type TrainingDay } from "@/lib/history/insights";

export function RecentBests({items}:{items:Best[]}){
  return <ul className="divide-y">{items.map((b,i)=><li key={i}>
    <Link className="flex items-center gap-3 py-3 hover:underline" href={"/progress?id="+b.id}>
      <Trophy className="shrink-0 text-accent" size={19}/>
      <div className="min-w-0 flex-1">
        <strong className="block break-words">{b.name}</strong>
        <span className="text-sm text-muted-foreground">{dateLabel(b.date)} · {b.reps} reps</span>
      </div>
      <div className="text-right tabular-nums">
        <strong>{format(b.kg)} kg</strong>
        <span className="block text-sm font-bold text-accent">+{format(b.kg-b.before)} kg</span>
      </div>
    </Link>
  </li>)}</ul>;
}

export function HomeProgress({days,today}:{days:TrainingDay[];today:Date}){
  const stats=overview(days,today);
  return <section className="panel col-span-full">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2><TrendingUp/>Your progress</h2>
      <Link href="/progress" className="inline-flex min-h-11 items-center gap-1 font-bold text-accent">View progress <ArrowUpRight size={18}/></Link>
    </div>
    <div className="grid items-center gap-4 md:grid-cols-2">
      <div className="grid grid-cols-2 gap-3">
        <Metric label="Volume this week" value={format(stats.volume)+" kg"}/>
        <Metric label="Bests this month" value={String(stats.monthly)}/>
      </div>
      {stats.improvements.length?<div><p className="kicker">Recent bests</p><RecentBests items={stats.improvements.slice(0,2)}/></div>:
        <p className="text-muted-foreground">Beat a previous load at the same reps to earn a personal best.</p>}
    </div>
  </section>;
}

function Metric({value,label}:{value:string;label:string}){
  return <div className="min-w-0 rounded-2xl bg-muted p-4">
    <p className="text-sm font-medium text-muted-foreground">{label}</p>
    <p className="mt-1 break-words text-2xl font-extrabold tracking-tight tabular-nums">{value}</p>
  </div>;
}

export function Chart({points,unit="kg",body=false}:{points:ReturnType<typeof exerciseStats>["points"];unit?:string;body?:boolean}){
  const [index,setIndex]=useState(points.length-1);
  if(!points.length)return <p role="status" className="rounded-xl bg-muted p-5">{body?"No readings for this period. Try a longer period or log a measurement.":"No sets at these reps in this period. Try a longer period or another rep count."}</p>;
  const current=points[index];
  const peak=points.reduce((n,p)=>Math.max(n,p.kg),0);
  const low=points.reduce((n,p)=>Math.min(n,p.kg),peak);
  const padding=Math.max(1,(peak-low)*0.15);
  const floor=body?Math.max(0,Math.floor(low-padding)):0;
  const top=body?Math.ceil(peak+padding):Math.max(1,Math.ceil(peak*1.1));
  const x=(i:number)=>points.length===1?50:100*i/(points.length-1);
  const y=(kg:number)=>100-(100*(kg-floor)/(top-floor));
  const line=points.map((p,i)=>x(i)+","+y(p.kg)).join(" ");
  const description=dateLabel(current.date)+" · "+format(current.kg)+" "+unit;
  return <div className="rounded-2xl bg-zinc-950 p-4 text-white">
    <div className="flex items-center justify-between gap-2">
      <div aria-live="polite">
        <p className="text-sm text-zinc-300">{dateLabel(current.date)} · {index+1}/{points.length}</p>
        <p className="text-3xl font-bold tabular-nums text-lime-400">{format(current.kg)} {unit}</p>
      </div>
      <div className="flex gap-1">{[-1,1].map(n=><button key={n} type="button"
        className="grid size-11 place-items-center rounded-full border border-zinc-600 disabled:opacity-30"
        aria-label={(n===1?"Next ":"Previous ")+(body?"reading":"session")} disabled={!points[index+n]} onClick={()=>setIndex(index+n)}>
        {n===1?<ChevronRight/>:<ChevronLeft/>}
      </button>)}</div>
    </div>
    <div className="my-6 flex gap-3">
      <div aria-hidden="true" className="flex h-40 flex-col justify-between text-right text-xs tabular-nums text-zinc-400">
        <span>{format(top)}</span><span>{format((top+floor)/2)}</span><span>{format(floor)}</span>
      </div>
      <div className="relative mr-2 mt-2 h-36 min-w-0 flex-1">
        <svg aria-hidden="true" className="h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs><linearGradient id="load-fill" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#a3e635" stopOpacity=".35"/><stop offset="1" stopColor="#a3e635" stopOpacity=".02"/>
          </linearGradient></defs>
          {[0,50,100].map(v=><line key={v} x1="0" x2="100" y1={v} y2={v} stroke="#3f3f46" vectorEffect="non-scaling-stroke"/>)}
          {points.length>1&&<>
            <polygon points={"0,100 "+line+" 100,100"} fill="url(#load-fill)"/>
            <polyline points={line} fill="none" stroke="#a3e635" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
          </>}
          <line x1={x(index)} x2={x(index)} y1="0" y2="100" stroke="#a3e635" strokeDasharray="3 4" vectorEffect="non-scaling-stroke"/>
        </svg>
        {points.length<=30&&points.map((p,i)=><span key={p.id} className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime-400" style={{left:x(i)+"%",top:y(p.kg)+"%"}}/>)}
        <span className="absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-lime-500" style={{left:x(index)+"%",top:y(current.kg)+"%"}}/>
        {points.length>1&&<input type="range" aria-label={body?"Explore measurements":"Explore recorded loads"} min={0} max={points.length-1} value={index}
          aria-valuetext={description} onChange={e=>setIndex(Number(e.target.value))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 focus-visible:opacity-30"/>}
      </div>
    </div>
    {points.length===1?<p className="text-sm text-zinc-300">{body?"Log another reading to see your trend.":"One session recorded. A second session at these reps will start the trend line."}</p>:
      <div className="flex justify-between text-xs text-zinc-300"><span>{dateLabel(points[0].date)}</span><span>{dateLabel(points[points.length-1].date)}</span></div>}
    {!body&&<Link className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-lime-400" href={"/progress?id="+current.id}>Open selected workout <ArrowUpRight size={16}/></Link>}
  </div>;
}

function Explorer({exercise,today,range}:{exercise:Exercise;today:Date;range:Period}){
  const counts=[...new Set(exercise.points.flatMap(p=>p.sets.map(s=>s.reps)).filter(Boolean))].sort((a,b)=>a-b);
  const [reps,setReps]=useState(()=>exercise.points.slice().reverse().flatMap(p=>p.sets).find(s=>s.reps>0)?.reps??0);
  const stats=exerciseStats(exercise,reps,today,range);
  return <>
    {!!counts.length&&<>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">Heaviest set per session</h3>
        <label className="text-sm">Reps
          <select className="ml-2 min-h-11 rounded-xl border bg-background px-3 text-base" value={reps} onChange={e=>setReps(+e.target.value)}>
            {counts.map(n=><option key={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <Chart key={range+":"+reps} points={stats.points}/>
      <div className="grid grid-cols-2 gap-2">
        <Metric label={"All-time best · "+reps+" reps"} value={stats.best===undefined?"—":format(stats.best)+" kg"}/>
        <Metric label="Previous record" value={stats.previous===undefined?"—":format(stats.previous)+" kg"}/>
      </div>
    </>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-bold">All sets · {range}</h3>
      <strong className="text-accent">{format(stats.total)} kg volume</strong>
    </div>
    <div className="max-h-80 divide-y overflow-y-auto">
      {stats.sessions.slice().reverse().map(p=><details key={p.id} className="py-2">
        <summary className="min-h-11 cursor-pointer py-2 font-medium">{dateLabel(p.date)} · {p.sets.length} {p.sets.length===1?"set":"sets"} · {format(volume(p.sets))} kg</summary>
        <ul>{p.sets.slice().sort((a,b)=>a.number-b.number).map((s,i)=><li key={i} className="py-1 tabular-nums">Set {s.number} · {s.reps} reps × {format(s.kg)} kg</li>)}</ul>
        <Link className="inline-block py-2 text-accent underline" href={"/progress?id="+p.id}>View workout</Link>
      </details>)}
    </div>
  </>;
}

export function Performance({owner}:{owner:string}){
  const [data,setData]=useState<Awaited<ReturnType<typeof loadProgress>>|null>();
  const [retry,setRetry]=useState(0);
  const [choice,select]=useState(0);
  const [range,filter]=useState<Period>("30 days");
  useEffect(()=>{
    let active=true;
    loadProgress(owner).catch(()=>null).then(result=>{if(active)setData(result)});
    return ()=>{active=false};
  },[owner,retry]);
  if(data===undefined)return <p role="status">Loading progress…</p>;
  if(!data)return <p role="alert">Couldn’t load your progress. <button className="underline" onClick={()=>{setData(undefined);setRetry(retry+1)}}>Retry</button></p>;
  if(!data.days.length)return <section className="panel"><h2>Start tracking your progress</h2>
    <p>Finish a workout to see your first data point.</p><Link className="start" href="/session">Start workout</Link></section>;
  const today=new Date();
  const stats=overview(data.days,today,data.goal);
  const selected=data.exercises[choice];
  return <div className="space-y-5">
    <section className="panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Training overview</h2>
        <span className="kicker">{stats.week.active.size}{data.goal?" / "+data.goal:""} training days this week</span>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        <Metric label="Workouts this week" value={String(stats.week.workouts)}/>
        <Metric label="Weekly volume" value={format(stats.volume)+" kg"}/>
        <Metric label="Bests this month" value={String(stats.monthly)}/>
        <Metric label="4-week consistency" value={stats.consistency===null?"—":stats.consistency+"%"}/>
        <Metric label="Active streak" value={stats.streak+(stats.streak===1?" week":" weeks")}/>
      </div>
      <details className="text-sm text-muted-foreground"><summary className="cursor-pointer">How these numbers work</summary>
        <p className="mt-2">Weekly totals start Monday in your local time. Consistency counts days trained against your current weekly goal over the last four full weeks, capped at the goal each week. A streak counts consecutive weeks with at least one workout, including last week if this week is still empty.</p>
        <p className="mt-2">Volume is recorded kg × reps. Exercise dates use each workout’s saved time zone. Timed exercises are excluded from load comparisons. A new best requires beating an earlier load at the same reps. Personal exercises match by name and reviewed exercises by version and exercise.</p>
      </details>
    </section>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      {selected&&<section className="panel">
        <h2><TrendingUp/>Exercise progression</h2>
        <ExerciseSearch label="Choose exercise"
          current={selected.name + (selected.version ? " · Reviewed " + selected.version.slice(0,8) : "")}
          items={data.exercises.map((e,i) => ({name:e.name, index:i,
            detail:e.version ? "Reviewed " + e.version.slice(0,8) : "Personal"}))}
          onChoose={item => select(item.index)}/>
        <div className="flex flex-wrap gap-1">{ranges.map(r=><button type="button" key={r} aria-pressed={r===range}
          className="min-h-11 rounded-full bg-muted px-3 text-sm font-bold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          onClick={()=>filter(r)}>{r}</button>)}</div>
        <Explorer key={choice} exercise={selected} today={today} range={range}/>
      </section>}
      <section className="panel">
        <h2><Trophy/>Personal bests</h2>
        {stats.improvements.length?<div className="max-h-[34rem] overflow-y-auto"><RecentBests items={stats.improvements}/></div>:
          <p>Your first lift sets a baseline. Beat that load at the same reps to see a new record here.</p>}
      </section>
    </div>
  </div>;
}
