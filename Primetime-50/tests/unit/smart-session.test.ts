import { expect, it } from "vitest";
import { isBest, lastSet, personalDraft, plannedDraft } from "@/lib/session-draft";
import { comparison } from "@/lib/session";
import { personalRecord } from "./history-fixture";

it("uses the same numbered set from the latest completed personal workout, including bodyweight",()=>{
  const latest=personalRecord(2), older=personalRecord(1);
  const row=latest.exercise_set_logs[1];
  row.weight=0;
  latest.exercise_set_logs=[row];
  const {previous}=comparison([latest,older]);
  expect(lastSet(previous,row.exercise_name,1)).toBeUndefined();
  expect(lastSet(previous,row.exercise_name,2)).toMatchObject({reps:8,kg:0,date:"2026-10-12"});
  expect(lastSet(previous,"other",2)).toBeUndefined();
});

it("highlights only the strongest confirmed improvement for the same exercise and reps",()=>{
  const {best}=comparison([personalRecord(1)]);
  const [a,b]=personalRecord(2).exercise_set_logs;
  expect(isBest(b,best,[b])).toBe(false);
  a.weight=16;
  b.weight=17;
  expect(isBest(a,best,[a,b])).toBe(false);
  expect(isBest(b,best,[a,b])).toBe(true);
  expect(isBest(b,null,[b])).toBe(false);
  expect(isBest({...b,reps:4},best,[b])).toBe(false);
  expect(isBest({...b,exercise_name:"other"},best,[b])).toBe(false);
});

it("rejects malformed paused sets, invalid clocks and mismatched workout formats",()=>{
  const draft={elapsed:3000,restLeft:12000,sets:[],notes:{Curl:"keep"},name:"Curl",added:[],drafts:{},goals:{},rest:"60"};
  expect(personalDraft.parse(draft)).toEqual(draft);
  expect(plannedDraft.safeParse(draft).success).toBe(false);
  expect(personalDraft.safeParse({...draft,sets:[{}]}).success).toBe(false);
  expect(personalDraft.safeParse({...draft,elapsed:-1}).success).toBe(false);
});
