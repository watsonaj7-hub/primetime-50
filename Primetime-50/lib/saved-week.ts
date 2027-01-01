import { z } from "zod";
import moves from "./movements.json";
import { weekdays, type Slot } from "./weekly-plan";

export type Week = { day: string; slots: Slot[] }[];
export type SavedWeek = { id: string; sessions: Week; completed: string[] };

const schedule = z.array(z.object({
  day: z.string(),
  slots: z.array(z.object({
    id: z.string(), style: z.enum(["Strength","Functional","HIIT"]),
    minutes: z.number().int().min(1).max(120),
  })).min(1).max(8),
})).min(1).max(7);

export function packWeek(week: Week) {
  return week.map(({day,slots})=>({day,slots:slots.map(({move,minutes,style})=>({id:move.id,minutes,style}))}));
}

// Resolve stored identifiers through the current movement catalogue.
export function unpackWeek(input: unknown): Week {
  const rows = schedule.parse(input);
  return rows.map(({day,slots},i)=>{
    if (weekdays.indexOf(day) <= (i ? weekdays.indexOf(rows[i-1].day) : -1)
      || new Set(slots.map(s=>s.id)).size !== slots.length
      || slots.reduce((sum,s)=>sum+s.minutes,0)>120) throw Error("Invalid training day");
    return {day, slots: slots.map(({id,minutes,style})=>{
      const move=moves.find(m=>m.id===id && m.styles.includes(style));
      if(!move) throw Error("Movement unavailable");
      return {move,minutes,style};
    })};
  });
}

export function nextDay(plan: SavedWeek) {
  const {sessions,completed}=plan;
  const start=sessions.findIndex(s=>s.day===completed.at(-1))+1;
  return [...sessions.slice(start),...sessions.slice(0,start)].find(s=>!completed.includes(s.day));
}

export function dayLink(id:string,day:string){
  return "/workout?"+new URLSearchParams({plan:id,day});
}
