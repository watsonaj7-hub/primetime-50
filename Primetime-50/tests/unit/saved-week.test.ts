import { it,expect } from "vitest";
import { buildWeek } from "@/lib/weekly-plan";
import { packWeek,unpackWeek,nextDay } from "@/lib/saved-week";

const sessions=buildWeek({mode:"Hybrid",days:3,minutes:30,gear:["Bodyweight","Dumbbells"]});
it("loads the same movements, styles, days and timings",()=>{
  expect(unpackWeek(packWeek(sessions))).toEqual(sessions);
});
it("advances around completed days and stops at the end",()=>{
  const next=(...completed:string[])=>nextDay({sessions,id:"plan",completed})?.day;
  expect(next()).toBe("Monday");
  expect(next("Monday")).toBe("Wednesday");
  expect(next("Wednesday")).toBe("Friday");
  expect(next("Wednesday","Friday")).toBe("Monday");
  expect(next("Monday","Wednesday","Friday")).toBeUndefined();
});
it("rejects missing movements and repeated days",()=>{
  const packed=packWeek(sessions);
  expect(()=>unpackWeek([...packed,packed[0]])).toThrow();
  packed[0].slots[0].id="unknown";
  expect(()=>unpackWeek(packed)).toThrow();
});
