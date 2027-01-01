import { expect, it } from "vitest";
import { extraSlot, searchExercises, sessionTarget } from "@/lib/exercise-search";

it("finds partial names across punctuation and ranks prefixes first", () => {
  expect(searchExercises(" Barbell-CUR ")[0].name).toBe("Barbell Curl");
  expect(searchExercises("curl hamm")[0].name).toBe("Hammer Curls");
  expect(searchExercises("xyzxyz")).toEqual([]);
});

it("adds three sets across the library and keeps timed targets", () => {
  for (const move of searchExercises("")) {
    const slot = extraSlot(move);
    expect(move.styles).toContain(slot.style);
    expect(sessionTarget(slot, true).count).toBe(3);
  }
  const plank = extraSlot(searchExercises("plank").find(m => m.id === "Plank")!);
  expect(sessionTarget(plank, true).work).toBe(20);
  expect(sessionTarget({ ...plank, minutes: 2 }, false).count).toBe(1);
});
