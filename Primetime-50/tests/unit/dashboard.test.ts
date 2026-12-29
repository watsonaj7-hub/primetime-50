import {expect,test} from "vitest";
import {weekSummary,answers,dayKey} from "@/lib/dashboard";

test("Counts completed sessions and unique local training days across a year boundary",()=>{
  const now=new Date(2027,0,3,19);
  const items=[-7,-6,-6,0,1].map(offset=>({at:new Date(2027,0,3+offset,11).toISOString(),sets:2,reps:20}));
  const result=weekSummary(now,items);
  expect(result.days[0]).toBe("2026-12-28");
  expect(result.days[6]).toBe(dayKey(now));
  expect(result.active.size).toBe(2);
  expect([result.workouts,result.sets,result.reps]).toEqual([3,6,60]);
  expect(weekSummary(new Date(2027,0,4,0),items).workouts).toBe(0);
});
test("Requires all check-in answers and rejects owner overrides",()=>{
  const entry={sleep:"Poor",energy:"Steady",soreness:"High",discomfort:false};
  expect(answers.parse(entry)).toEqual(entry);
  for(const invalid of [{sleep:""},{energy:"Unknown"},{discomfort:undefined},{user_id:"other"}]){
    expect(answers.safeParse({...entry,...invalid}).success).toBe(false);
  }
});
