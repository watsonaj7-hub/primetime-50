import moves from "./movements.json";
import { z } from "zod";
import { recordedSetSchema } from "./validation/workout";
import type { Entry, comparison } from "./session";

const text = z.string().max(600);
const dictionary = z.record(z.string(), text);
const sets = z.array(recordedSetSchema).max(100).refine(rows =>
  new Set(rows.map(s=>s.id)).size===rows.length && rows.every(s=>s.reps!==null && s.weight!==null)
);
const ms = z.number().int().nonnegative().safe();
const common = { notes: dictionary, elapsed: ms, sets, restLeft: ms };
const uuid = z.string().uuid();
export const personalDraft = z.object({
  ...common, added: z.array(text).max(100), name: text, rest: text,
  drafts: z.record(z.string(),dictionary),
  goals: z.record(z.string(),z.object({count:text,targetKg:text,targetReps:text})),
});
export const plannedDraft = z.object({
  ...common, id: uuid, timezone:text, start:ms, revision: z.number().int().nonnegative(),
  timed:z.array(uuid).max(100), rests:dictionary,
  fields:z.record(z.string(),z.object({reps:text,weight:text})),
  groups:z.array(z.object({
    key:uuid, added:z.boolean(), ids:z.array(uuid).min(1).max(6),
    moveId:text.refine(id=>moves.some(m=>m.id===id)), style:z.enum(["Strength","Functional","HIIT"]), minutes:z.number().int().min(0).max(120)
  })).min(1).max(100),
  work:z.object({key:uuid,left:ms}).nullable(),
}).refine(draft=>{
  const ids=draft.groups.flatMap(g=>g.ids);
  return ids.length<=100 && new Set(ids).size===ids.length &&
    draft.timed.every(id=>ids.includes(id)) &&
    draft.sets.every(s=>draft.groups.some(g=>g.key===s.exercise_key && g.ids[s.set_number-1]===s.id));
});

type History = ReturnType<typeof comparison>;
export function lastSet(previous: History["previous"] | undefined, name:string, number:number) {
  return previous?.[name]?.find(s => s.number === number);
}

// Compare like-for-like loads and only mark the top confirmed set at each rep count.
export function isBest(entry: Entry, history: History["best"] | null, logged: Entry[]) {
  const best = history?.find(b=>b.name===entry.exercise_name && b.reps===entry.reps);
  if (!best || entry.weight===null || entry.weight<=best.kg) return false;
  return !logged.some(s=>s.exercise_name===entry.exercise_name && s.reps===entry.reps &&
    (s.weight! > entry.weight! || (s.weight===entry.weight && s.set_number<entry.set_number)));
}
