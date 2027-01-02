"use client";
import { useState } from "react";
import { Activity, Dumbbell, Timer, Bookmark, Footprints } from "lucide-react";
import { matchingNames } from "@/lib/movement-match";
import movements from "@/lib/movements.json";
import { TrainingClock } from "@/components/training-clock";
import { Button } from "@/components/ui/button";

const styles = ["All", "Strength", "Functional", "HIIT"];
const icons = [Activity, Dumbbell, Footprints, Timer];
const unique = (values: string[]) => [...new Set(values)].sort((a,b)=>a.localeCompare(b));
const equipment = unique(movements.map(m => m.equipment));
const muscles = unique(movements.flatMap(m => m.muscles));
const normalise = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g,"");
const field = "min-h-12 min-w-0 w-full rounded-lg border bg-card px-3 text-base font-normal";
export function MovementBrowser(){
  const [style,setStyle]=useState("All");
  const [gear,setGear]=useState("");
  const [muscle,setMuscle]=useState("");
  const [query,setQuery]=useState("");
  const [saved,setSaved]=useState<string[]>([]);
  const [only,setOnly]=useState(false);
  const nameMatches = new Set(matchingNames(movements, query));
  const results=movements.filter(m=>(style==="All"||m.styles.includes(style)) &&
    (!gear||gear===m.equipment) && (!muscle||m.muscles.includes(muscle)) &&
    (!only||saved.includes(m.id)) &&
    (nameMatches.has(m) || (normalise(query) !== "" && normalise([m.name,m.equipment,...m.muscles,...m.styles].join(" ")).includes(normalise(query)))));
  function reset(){setStyle("All");setGear("");setMuscle("");setQuery("");setOnly(false);}
  return <div className="space-y-5">
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {styles.map((s,i)=>{
        const Icon=icons[i];
        return <button type="button" key={s} aria-pressed={style===s} onClick={()=>setStyle(s)}
          className={"flex flex-wrap items-center gap-2 rounded-xl border p-3 font-bold "+(style===s?"bg-primary text-primary-foreground":"bg-card hover:bg-secondary")}>
          <Icon size={19}/>{s}<span className="ml-auto text-sm font-normal">{movements.filter(m=>!i||m.styles.includes(s)).length}</span>
        </button>;
      })}
    </div>
    <details className="rounded-xl border bg-card p-4">
      <summary className="cursor-pointer font-semibold text-primary">Interval timer · work and rest</summary>
      <p className="my-3 text-sm">HIIT alternates high-intensity efforts with recovery. Choose your own timing. Keep this page open. Timers do not log workouts.</p>
      <TrainingClock/>
    </details>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm font-semibold sm:col-span-2">Search exercises
        <input type="search" className={field} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Try squat, row or kettlebell" /></label>
      <label className="text-sm font-semibold">Equipment<select className={field} value={gear} onChange={e=>setGear(e.target.value)}>
        <option value="">All equipment</option>{equipment.map(g=><option key={g} value={g}>{g[0].toUpperCase()+g.slice(1)}</option>)}</select></label>
      <label className="text-sm font-semibold">Primary muscle<select className={field} value={muscle} onChange={e=>setMuscle(e.target.value)}>
        <option value="">All muscles</option>{muscles.map(g=><option key={g} value={g}>{g[0].toUpperCase()+g.slice(1)}</option>)}</select></label>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <span role="status" className="mr-auto font-bold">{results.length} {results.length===1?"exercise":"exercises"}</span>
      <Button variant={only?"default":"outline"} aria-pressed={only} onClick={()=>setOnly(!only)}>Shortlist ({saved.length})</Button>
      <Button variant="ghost" onClick={reset}>Clear filters</Button>
    </div>
    {only && <p>Bookmarks last until you leave or reload this page.</p>}
    {!results.length && <p className="rounded-xl border bg-card p-5">{only&&!saved.length?"Use the bookmark on an exercise to add it here.":"No matching exercises. Clear filters to see the full library."}</p>}
    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {results.map(m=>{
        const active=saved.includes(m.id);
        return <li key={m.id} className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex flex-wrap gap-2">{m.styles.map(s=><span key={s} className={"rounded-md px-2 py-1 text-xs font-bold "+(s==="HIIT"?"bg-orange-100 text-orange-900":s==="Functional"?"bg-sky-100 text-sky-900":"bg-teal-100 text-teal-900")}>{s}</span>)}</div>
          <div className="mt-2 flex items-center justify-between gap-2"><h2 className="text-lg font-bold">{m.name}</h2>
            <Button variant="ghost" size="icon" className="shrink-0 text-primary" aria-label={"Bookmark "+m.name} aria-pressed={active} onClick={()=>setSaved(active?saved.filter(id=>id!==m.id):[...saved,m.id])}><Bookmark fill={active?"currentColor":"none"}/></Button></div>
          <p className="text-sm capitalize text-muted-foreground">{m.equipment} · {m.muscles.join(", ")} · {m.level}</p>
        </li>;
      })}
    </ul>
    <p className="text-sm">Exercise data from <a className="underline" href="https://github.com/yuhonas/free-exercise-db/tree/a304abf2afcf2d2e89db658431f2a1ae52b5ebf1">Free Exercise DB</a> (Unlicense). PrimeFit assigned the training styles. Equipment lists show the main item only.</p>
  </div>;
}
