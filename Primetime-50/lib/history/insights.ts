import { dayKey, weekSummary, type Activity } from "@/lib/dashboard";
import { ordered, recordDay, type HistoryRecord } from "./records";

export const ranges = ["7 days","30 days","90 days","6 months","All time"] as const;
export type Period = typeof ranges[number];
export type Lift = {number:number; reps:number; kg:number};
export type Point = {id:string; date:string; sets:Lift[]};
export type Exercise = {name:string; version:string|null; points:Point[]};
export type Best = {name:string; reps:number; kg:number; before:number; date:string; id:string};
export type TrainingDay = Activity & {volume:number; improvements:Best[]};
export type Insights = {exercises:Exercise[]; days:TrainingDay[]};

export const format = (value:number) => value.toLocaleString("en-AU",{maximumFractionDigits:2});
export const volume = (sets:Lift[]) => sets.reduce((n,s)=>n+s.reps*s.kg,0);
export function dateLabel(date:string) {
  return new Date(date+"T12:00:00Z").toLocaleDateString("en-AU",{timeZone:"UTC",day:"numeric",month:"short",year:"numeric"});
}

export function insights(records:HistoryRecord[]):Insights {
  const groups=new Map<string,Exercise>();
  const highs=new Map<string,number>();
  const days:TrainingDay[]=[];
  for(const r of ordered(records).reverse()){
    if(!r.completed)continue;
    const date=recordDay(r);
    const day:TrainingDay={at:r.performed_at,sets:r.exercise_set_logs.length,reps:0,volume:0,improvements:[]};
    const peaks=new Map<string,{name:string;kg:number;reps:number}>();
    for(const row of r.exercise_set_logs){
      const {exercise_name:name,exercise_key:key,reps,weight:kg}=row;
      if(reps===null || kg===null)continue;
      day.reps+=reps;
      if(r.record_mode==="reviewed" && !r.prescription_snapshot.prescription.exercises.some(e=>e.exercise_key===key&&e.duration_seconds===null))continue;
      const group=JSON.stringify([name,r.catalogue_version_id,r.record_mode==="reviewed"?key:null]);
      if(!groups.has(group))groups.set(group,{name,version:r.catalogue_version_id,points:[]});
      const points=groups.get(group)!.points;
      if(points.at(-1)?.id!==r.id)points.push({id:r.id,date,sets:[]});
      points.at(-1)!.sets.push({kg,reps,number:row.set_number});
      day.volume+=kg*reps;
      const series=group+":"+reps;
      if(reps>0 && kg>(peaks.get(series)?.kg??-1))peaks.set(series,{name,kg,reps});
    }
    for(const [series,lift] of peaks){
      const before=highs.get(series);
      if(before!==undefined && lift.kg>before)day.improvements.push({...lift,before,date,id:r.id});
      if(before===undefined||lift.kg>before)highs.set(series,lift.kg);
    }
    days.push(day);
  }
  return {days:days.reverse(),exercises:[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name))};
}

export function firstDay(today:Date,range:Period){
  if(range==="All time")return "";
  const d=new Date(today);
  d.setHours(12,0,0,0);
  if(range==="6 months"){
    const n=d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth()-6);
    d.setDate(Math.min(n,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));
  }else d.setDate(d.getDate()-parseInt(range,10)+1);
  return dayKey(d);
}

export function exerciseStats(exercise:Exercise,reps:number,today:Date,range:Period){
  const first=firstDay(today,range);
  const sessions=exercise.points.filter(p=>p.date>=first && p.date<=dayKey(today));
  const series=exercise.points.flatMap(p=>{
    if(p.date>dayKey(today))return [];
    const matching=p.sets.filter(s=>s.reps===reps && s.reps>0);
    return matching.length?[{id:p.id,date:p.date,kg:Math.max(...matching.map(s=>s.kg))}]:[];
  });
  let best:number|undefined,previous:number|undefined;
  for(const point of series){
    if(best===undefined||point.kg>best){previous=best;best=point.kg;}
  }
  return {sessions,points:series.filter(p=>p.date>=first),best,previous,
    total:sessions.reduce((n,p)=>n+volume(p.sets),0)};
}

export function overview(days:TrainingDay[],today:Date,goal?:number){
  const valid=days.filter(d=>Date.parse(d.at)<=today.getTime());
  const week=weekSummary(today,valid);
  const active=new Set(valid.map(d=>dayKey(new Date(d.at))));
  const monday=new Date(week.days[0]+"T12:00:00");
  const totals=new Map<number,number>();
  for(const day of active){
    const offset=Math.ceil(Math.round((monday.getTime()-new Date(day+"T12:00:00").getTime())/86400000)/7);
    totals.set(offset,(totals.get(offset)??0)+1);
  }
  let streak=0;
  for(let i=week.active.size?0:1;totals.has(i);i++)streak++;
  const achieved=[1,2,3,4].reduce((n,i)=>n+Math.min(goal??0,totals.get(i)??0),0);
  const month=dayKey(today).slice(0,7);
  const improvements=valid.flatMap(d=>d.improvements);
  return {week,streak,consistency:goal?Math.round(100*achieved/(goal*4)):null,
    monthly:improvements.filter(b=>b.date.startsWith(month)).length,improvements,
    volume:valid.reduce((n,d)=>week.days.includes(dayKey(new Date(d.at)))?n+d.volume:n,0)};
}
