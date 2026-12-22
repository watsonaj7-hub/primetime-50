import { expect, it } from "vitest";
import { phaseAt } from "@/components/training-clock";
import moves from "@/lib/movements.json";

it("has distinct identities and only reference metadata",()=>{
  expect(new Set(moves.map(m=>m.id)).size).toBe(moves.length);
  for(const m of moves){
    expect(Object.keys(m).sort()).toEqual(["equipment","id","level","muscles","name","styles"]);
    expect(m.muscles.length).toBeGreaterThan(0);
  }
  for(const s of ["Strength","Functional","HIIT"]) expect(moves.filter(m=>m.styles.includes(s)).length).toBeGreaterThanOrEqual(30);
});
it("changes phase on the boundary, stops without a final rest and catches up after a background tab",()=>{
  expect(phaseAt(0,20,10,2).left).toBe(20);
  expect(phaseAt(20,20,10,2)).toEqual({label:"Rest · Round 1 of 2",left:10});
  expect(phaseAt(30,20,10,2)).toEqual({label:"Work · Round 2 of 2",left:20});
  expect(phaseAt(50,20,10,2).left).toBe(0);
  expect(phaseAt(150,20,10,2).left).toBe(0);
  expect(phaseAt(29,0,30,1)).toEqual({label:"Rest",left:1});
  expect(phaseAt(30,0,30,1).left).toBe(0);
});
