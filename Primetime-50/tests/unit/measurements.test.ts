import { expect,it } from "vitest";
import { blank,display,goalProgress,metric,trend,valuesSchema } from "@/lib/measurements";

it("accepts partial entries, requiring a valid reading and keeping blank fields empty",()=>{
  expect(valuesSchema.safeParse(blank).success).toBe(false);
  expect(valuesSchema.safeParse({...blank,waist_cm:82}).success).toBe(true);
  expect(valuesSchema.safeParse({...blank,body_fat_percent:101}).success).toBe(false);
  expect(valuesSchema.safeParse({...blank,weight_kg:NaN}).success).toBe(false);
  expect(metric("weight_kg","",false)).toBeNull();
});
it("converts preferred units without changing percentages",()=>{
  expect(display("weight_kg",100,true)).toBe(220.46);
  expect(metric("weight_kg","220.46",true)).toBeCloseTo(100,2);
  expect(metric("waist_cm","30",true)).toBe(76.2);
  expect(metric("body_fat_percent","21",true)).toBe(21);
});
it("handles gain, loss, equal targets and overshooting",()=>{
  expect(goalProgress(80,85,90)).toBe(50);
  expect(goalProgress(90,85,80)).toBe(50);
  expect(goalProgress(90,95,80)).toBe(0);
  expect(goalProgress(90,79,80)).toBe(100);
  expect(goalProgress(80,80,80)).toBe(100);
});
it("skips missing values in the trend instead of fabricating zeros",()=>{
  const first={...blank,measured_on:"2026-12-01",updated_at:"v",weight_kg:86};
  expect(trend([first,{...first,weight_kg:null,waist_cm:96,measured_on:"2026-12-12"}],"weight_kg",false)).toEqual([{id:first.measured_on,date:first.measured_on,kg:86}]);
});
