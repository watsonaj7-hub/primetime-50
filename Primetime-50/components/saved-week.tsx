"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { nextDay, dayLink, type SavedWeek } from "@/lib/saved-week";
import { draftExample } from "@/lib/draft-examples";
import { prepareLog } from "@/app/builder/actions";
import { dayKey } from "@/lib/dashboard";
import { PlannedSession } from "./planned-session";

export function WeekOverview({ plan }: { plan: SavedWeek }) {
  const [choice, setChoice] = useState<{ id: string; day: string }>();
  const selected = (choice?.id === plan.id && !plan.completed.includes(choice.day)
    ? plan.sessions.find(s => s.day === choice.day)
    : undefined) ?? nextDay(plan);

  return <section className="panel mb-5">
    <div>
      <p className="kicker">My weekly plan</p>
      <p className="mt-1">{plan.completed.length} of {plan.sessions.length} workouts complete</p>
    </div>
    <div className="sticky top-[72px] z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 shadow-md">
      <h1 className="text-xl font-bold" aria-live="polite">
        {selected ? "Next workout · " + selected.day : "Week complete"}
      </h1>
      {selected ? <Link className="start" href={dayLink(plan.id, selected.day)}>Start next workout</Link> :
        <Link className="start" href="/builder">Build another week</Link>}
    </div>
    <fieldset className="min-w-0">
      <legend className="mb-3 text-sm font-medium">
        {selected ? "Select a day, then tap Start next workout." : "Completed workouts"}
      </legend>
      <div className="grid gap-3 md:grid-cols-2">
        {plan.sessions.map(({ day, slots }) => {
          const done = plan.completed.includes(day);
          const active = day === selected?.day;
          return <article key={day} className={"relative min-w-0 scroll-mt-56 rounded-xl border-2 p-4 " +
            (active ? "border-primary bg-primary/10" : "border-border")}>
            {!done && <input type="radio" name="training-day" aria-label={day}
              className="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
              checked={active} onChange={() => setChoice({ id: plan.id, day })} />}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2>{day}</h2>
              {done ? <strong className="text-primary">✓ Completed</strong> :
                active ? <strong className="rounded-full bg-primary px-3 py-1 text-sm text-primary-foreground">✓ Selected</strong> :
                <span className="text-sm font-semibold underline">Select day</span>}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{slots.reduce((sum,s) => sum+s.minutes,0)} min</p>
            <ul className="mt-2 divide-y">{slots.map(slot => <li className="py-2" key={slot.move.id}>
              <strong>{slot.move.name}</strong>
              <p className="text-sm text-muted-foreground">{slot.style} · {draftExample(slot)}</p>
            </li>)}</ul>
          </article>;
        })}
      </div>
    </fieldset>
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
