import { it, expect } from "vitest";
import { insights, overview, exerciseStats, firstDay, type TrainingDay } from "@/lib/history/insights";
import { personalRecord, historyRecord } from "./history-fixture";

it("counts only better same-rep session peaks, separating personal and reviewed lifts",()=>{
  const first=personalRecord(1), second=personalRecord(2),third=personalRecord(3);
  second.exercise_set_logs[0].weight=15;
  second.exercise_set_logs[1].weight=17;
  third.exercise_set_logs[0].weight=17;
  third.exercise_set_logs[1].reps=10;
  const partial=personalRecord(4);
  partial.completed=false;
  const result=insights([partial,third,second,first,historyRecord(5,90)]);
  expect(result.days).toHaveLength(4);
  expect(result.exercises).toHaveLength(2);
  expect(result.days.flatMap(d=>d.improvements)).toMatchObject([{kg:17,before:13.5,reps:8}]);
  const stats=exerciseStats(result.exercises.find(e=>!e.version)!,8,new Date(2026,9,13),"All time");
  expect(stats.points.map(p=>p.kg)).toEqual([13.5,17,17]);
  expect([stats.best,stats.previous]).toEqual([17,13.5]);
  expect(stats.total).toBe(26*8+32*8+17*8+13.5*10);
});
it("includes zero load, excludes timed lifts and keeps an empty interval empty",()=>{
  const p=personalRecord(1),r=historyRecord(2);
  p.exercise_set_logs.forEach(s=>s.weight=0);
  if(r.record_mode==="reviewed")r.prescription_snapshot.prescription.exercises[0].duration_seconds=20;
  const data=insights([p,r]);
  expect(data.exercises).toHaveLength(1);
  expect(exerciseStats(data.exercises[0],8,new Date(2027,0,1),"All time").best).toBe(0);
  expect(exerciseStats(data.exercises[0],8,new Date(2027,0,1),"30 days").points).toEqual([]);
});
it("uses inclusive calendar days and clamps six months across month lengths",()=>{
  expect(firstDay(new Date(2027,0,1),"7 days")).toBe("2026-12-26");
  expect(firstDay(new Date(2028,7,31),"6 months")).toBe("2028-02-29");
  expect(firstDay(new Date(2027,7,31),"6 months")).toBe("2027-02-28");
});
it("caps each full week and distinguishes days from sessions over New Year",()=>{
  const today=new Date(2027,0,5,18);
  const days:TrainingDay[]=[0,0,-2,-3,-4,-9,-23,1].map(n=>({
    at:new Date(2027,0,5+n,10).toISOString(),sets:1,reps:8,volume:80,improvements:[]
  }));
  const stats=overview(days,today,2);
  expect(stats.week.workouts).toBe(2);
  expect(stats.week.active.size).toBe(1);
  expect(stats.volume).toBe(160);
  expect(stats.streak).toBe(3);
  expect(stats.consistency).toBe(50);
  expect(overview(days.slice(2),today).streak).toBe(2);
  expect(overview([],today).consistency).toBeNull();
});
