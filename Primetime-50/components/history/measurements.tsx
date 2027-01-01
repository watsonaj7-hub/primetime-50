"use client";
import { useEffect, useRef, useState } from "react";
import { Ruler, Target, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/browser";
import { readMeasurements, storeReading, storeTarget } from "@/app/progress/measurements";
import { dayKey } from "@/lib/dashboard";
import { format, firstDay, dateLabel, ranges, type Period } from "@/lib/history/insights";
import { blank, display, goalProgress, keys, labels, metric, trend, unit, valuesSchema, weight,
  type Key, type Reading, type Values } from "@/lib/measurements";
import { Chart } from "./performance";

type Data = Awaited<ReturnType<typeof readMeasurements>>;
const field="mt-1 block min-h-12 w-full min-w-0 rounded-xl border bg-background p-3 text-base font-normal";
const filled=(r:Values)=>keys.some(k=>r[k]!==null);

export function Measurements(){
  const [data,setData]=useState<{owner:string;initial:Data}>();
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    const client=createClient();
    let owner:string|undefined;
    const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
      if(event==="SIGNED_OUT" || (owner && session?.user.id!==owner)){
        active=false;setData(undefined);setError("Account changed. Sign in again to view your measurements.");
      }
    });
    async function load(){
      const {data:{user},error}=await client.auth.getUser();
      if(error||!user)throw Error();
      owner=user.id;
      const initial=await readMeasurements(owner);
      if(active)setData({owner,initial});
    }
    load().catch(()=>{if(active)setError("Couldn’t load measurements. Please reload and try again.")});
    return ()=>{active=false;subscription.unsubscribe()};
  },[]);
  if(error)return <section role="alert">{error} <Button onClick={()=>location.reload()}>Reload</Button></section>;
  if(!data)return <p role="status">Loading measurements…</p>;
  return <Tracker key={data.owner} {...data}/>;
}

function Tracker({owner,initial}:{owner:string;initial:Data}){
  const {imperial}=initial;
  const today=dayKey(new Date());
  const [rows,setRows]=useState(initial.rows);
  const [target,setTarget]=useState(initial.target);
  const [goal,setGoal]=useState(target===null?"":String(display("weight_kg",target,imperial)));
  const [key,select]=useState<Key>("weight_kg");
  const [range,setRange]=useState<Period>("All time");
  const [date,setDate]=useState(today);
  const [editing,setEditing]=useState(false);
  const [draft,setDraft]=useState<Partial<Record<Key,string>>>({});
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [goalMessage,setGoalMessage]=useState("");
  const form=useRef<HTMLFormElement>(null);
  const existing=rows.find(r=>r.measured_on===date);
  const readings=rows.filter(filled);
  const points=trend(readings,key,imperial).filter(p=>p.date>=firstDay(new Date(),range));
  const last=points.at(-1);
  const change=last?last.kg-points[0].kg:0;
  const weights=readings.flatMap(r=>r.weight_kg===null?[]:[r.weight_kg]);
  const current=weights.at(-1);
  const u=unit("weight_kg",imperial);
  const pct=current!==undefined&&target!==null?goalProgress(weights[0],current,target):0;
  function open(day:string){
    if(Object.keys(draft).length && !confirm("Discard unsaved changes?"))return;
    setDraft({});setDate(day);setMessage("");setEditing(true);
    requestAnimationFrame(()=>form.current?.scrollIntoView({block:"start"}));
  }
  async function save(remove=false){
    if(busy)return;
    if(remove&&!confirm("Delete the measurements for "+dateLabel(date)+"?"))return;
    const values:Values={...blank};
    for(const k of keys){
      const input=draft[k];
      values[k]=input===undefined?existing?.[k]??null:metric(k,input,imperial);
    }
    if(!remove&&!valuesSchema.safeParse(values).success){
      setMessage(!filled(values)?"Enter at least one measurement.":"Check your entries. Weight must be 25–350 kg or equivalent, body fat 0–100% and lengths above zero up to 350 cm or equivalent.");
      return;
    }
    setBusy(true);
    const row=await storeReading(owner,date,existing?.updated_at??null,remove?null:values).catch(()=>null);
    setBusy(false);
    if(!row){setMessage("Save not confirmed. Check your connection or reload if this entry changed elsewhere.");return;}
    setRows([...rows.filter(r=>r.measured_on!==date),row].sort((a,b)=>a.measured_on.localeCompare(b.measured_on)));
    if(!remove){select(keys.find(k=>values[k]!==null&&draft[k]!==undefined)??keys.find(k=>values[k]!==null)!);setRange("All time");}
    setDraft({});setEditing(false);setMessage(remove?"Measurements deleted.":"Measurements saved.");
  }
  async function updateGoal(clear=false){
    if(busy|| (clear&&!confirm("Remove your weight target?")))return;
    const value=clear?null:metric("weight_kg",goal,imperial);
    if(!clear&&!weight.safeParse(value).success){setGoalMessage("Enter a target from 25 to 350 kg or equivalent.");return;}
    setBusy(true);
    const ok=await storeTarget(owner,value).catch(()=>false);
    setBusy(false);
    if(!ok){setGoalMessage("Target not saved. Please try again.");return;}
    setTarget(value);setGoal(value===null?"":String(display("weight_kg",value,imperial)));
    setGoalMessage(clear?"Target removed.":"Target saved.");
  }
  return <div className="space-y-5">
    <section className="panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2><Ruler/>Body measurements</h2>
        {!editing&&<Button disabled={busy} onClick={()=>open(today)}>Log measurements</Button>}
      </div>
      <p className="text-sm text-muted-foreground">Private to your account. Log any readings you have. Profile measurements stay separate.</p>
      {editing&&<form ref={form} className="scroll-mt-24 space-y-4" onSubmit={e=>{e.preventDefault();void save()}}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <label className="block max-w-xs text-sm font-semibold">Measurement date
            <input className={field} type="date" min="1900-01-01" max={today} required value={date}
              onChange={e=>open(e.target.value)}/>
          </label>
          {existing&&filled(existing)&&<p className="text-sm font-bold text-accent">Editing the saved entry for {dateLabel(date)}</p>}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {keys.map(k=>{
              const previous=existing?.[k];
              return <label key={k} className="min-w-0 text-sm font-semibold">{labels[k]} ({unit(k,imperial)})
                <input className={field} name={k} type="number" min="0" step="any" inputMode="decimal"
                  value={draft[k]??(previous==null?"":String(display(k,previous,imperial)))}
                  onChange={e=>setDraft({...draft,[k]:e.target.value})}/>
              </label>;
            })}
          </div>
          <p className="text-sm text-muted-foreground">Enter your own body fat reading if available. Use the same side for arm and thigh each time.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{busy?"Saving…":"Save measurements"}</Button>
            <Button type="button" variant="outline" onClick={()=>{setEditing(false);setDraft({});setMessage("")}}>Cancel</Button>
            {existing&&filled(existing)&&<Button variant="outline" type="button" onClick={()=>save(true)}>Delete entry</Button>}
          </div>
        </fieldset>
      </form>}
      {message&&<p role="status">{message}</p>}
    </section>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section className="panel">
        <h2><TrendingUp/>Measurement trends</h2>
        <select aria-label="Choose measurement" className={field} value={key} onChange={e=>select(e.target.value as Key)}>
          {keys.map(k=><option key={k} value={k}>{labels[k]} ({unit(k,imperial)})</option>)}
        </select>
        <div className="flex flex-wrap gap-1">{ranges.map(r=><button key={r} aria-pressed={range===r}
          className="min-h-11 rounded-full bg-muted px-3 text-sm font-bold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          onClick={()=>setRange(r)}>{r}</button>)}</div>
        {points.length>1&&<p className="text-sm">Change since {dateLabel(points[0].date)} · <strong>{change>0?"+":""}{format(change)} {key==="body_fat_percent"?"percentage points":unit(key,imperial)}</strong></p>}
        <Chart key={key+range+points.length} points={points} body unit={unit(key,imperial)}/>
      </section>
      <section className="panel">
        <h2><Target/>Weight goal</h2>
        {current!==undefined?<div><p className="kicker">Latest weight</p>
          <strong className="text-3xl tabular-nums">{display("weight_kg",current,imperial)} {u}</strong></div>:
          <p>Log a weight to start tracking your goal.</p>}
        {target!==null&&current!==undefined&&<>
          <div className="space-y-2">
            <p>Target · {display("weight_kg",target,imperial)} {u}</p>
            <div role="progressbar" aria-label="Weight goal progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary" style={{width:pct+"%"}}/>
            </div>
            <p className="text-sm">{pct}% from your first reading towards target</p>
            <p className="font-bold">{display("weight_kg",Math.abs(current-target),imperial)===0?"At target":display("weight_kg",Math.abs(current-target),imperial)+" "+u+(current>target?" above target":" below target")}</p>
          </div>
        </>}
        <form onSubmit={e=>{e.preventDefault();void updateGoal()}} className="space-y-3">
          <label className="block text-sm font-semibold">Target weight ({u})
            <input required type="number" step="any" inputMode="decimal" className={field} disabled={busy}
              value={goal} onChange={e=>{setGoal(e.target.value);setGoalMessage("")}}/>
          </label>
          <div className="flex flex-wrap gap-2"><Button disabled={busy}>Save target</Button>
            {target!==null&&<Button type="button" variant="outline" disabled={busy} onClick={()=>updateGoal(true)}>Remove target</Button>}
          </div>
          {goalMessage&&<p role="status">{goalMessage}</p>}
        </form>
      </section>
    </div>
    <section className="panel">
      <h2>Measurement history</h2>
      {!readings.length&&<p>Your first entry will appear here.</p>}
      <ul className="max-h-96 divide-y overflow-y-auto">{readings.slice().reverse().map(r=>
        <li className="flex items-start justify-between gap-2 py-3" key={r.measured_on}>
          <div><strong>{dateLabel(r.measured_on)}</strong>
            <p className="text-sm text-muted-foreground">{keys.filter(k=>r[k]!==null).map(k=>labels[k]+" "+display(k,r[k]!,imperial)+" "+unit(k,imperial)).join(" · ")}</p>
          </div>
          <Button variant="outline" disabled={busy} aria-label={"Edit "+r.measured_on} onClick={()=>open(r.measured_on)}>Edit</Button>
        </li>)}</ul>
    </section>
  </div>;
}
