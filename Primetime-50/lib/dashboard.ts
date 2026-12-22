import { z } from "zod";

export const choices = {
  sleep: ["Poor", "Fair", "Good"],
  energy: ["Low", "Steady", "High"],
  soreness: ["None", "Mild", "High"],
} as const;
export const answers = z.object({
  sleep: z.enum(choices.sleep), energy: z.enum(choices.energy),
  soreness: z.enum(choices.soreness), discomfort: z.boolean()
}).strict();
export type Answers = z.infer<typeof answers>;
export type Activity = { at: string; sets: number; reps: number };
export function dayKey(d: Date) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
}
export function weekSummary(today: Date, sessions: Activity[]) {
  const monday = new Date(today);
  monday.setHours(12,0,0,0);
  monday.setDate(today.getDate() - (today.getDay()+6)%7);
  const days = Array.from({length:7},(_,i)=>{
    const date = new Date(monday);
    date.setDate(monday.getDate()+i);
    return dayKey(date);
  });
  const thisWeek = sessions.filter(s=>days.includes(dayKey(new Date(s.at))) && Date.parse(s.at)<=today.getTime());
  const active = new Set(thisWeek.map(s=>dayKey(new Date(s.at))));
  return {days, active, workouts:thisWeek.length,
    sets:thisWeek.reduce((n,s)=>n+s.sets,0), reps:thisWeek.reduce((n,s)=>n+s.reps,0)};
}
