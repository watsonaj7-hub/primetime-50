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

it("matches unspaced words, accents and non-Latin names within the supplied pool", async () => {
  const {matchingNames} = await import("@/lib/movement-match");
  const choices = [{name:"Step-Up"}, {name:"Développé couché"}, {name:"深蹲"}];
  expect(matchingNames(choices, "stepu")).toEqual([choices[0]]);
  expect(matchingNames(choices, "couc dev")).toEqual([choices[1]]);
  expect(matchingNames(choices, "蹲")).toEqual([choices[2]]);
  expect(matchingNames(choices, "curl")).toEqual([]);
  expect(matchingNames(choices, "---")).toEqual([]);
});
