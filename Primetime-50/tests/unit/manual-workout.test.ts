import { expect, it } from "vitest";
import { manualExercise, moveExercise } from "@/lib/manual-workout";
import { personalDraft } from "@/lib/session-draft";

it("preserves history spelling and handles multilingual custom names", () => {
  expect(manualExercise("  sled   pull 2 ", [], ["Sled Pull 2"])).toEqual({name: "Sled Pull 2"});
  expect(manualExercise("barbell curl", [])).toEqual({name: "Barbell Curl"});
  expect(manualExercise("深蹲", [])).toEqual({name: "深蹲"});
  expect(manualExercise("step  UP", ["Step Up"]).error).toBeTruthy();
});

it("rejects unusable names and inherited dictionary keys", () => {
  for (const name of [" ", "...", "__proto__", "toString", "constructor", "a".repeat(101), "a\u0000b"])
    expect(manualExercise(name, []).error).toBeTruthy();
});

it("reorders the draft without mutating the original or losing custom names on pause", () => {
  const original = ["My press", "My row"];
  const added = moveExercise(original, 1, -1);
  expect(added).toEqual(["My row", "My press"]);
  expect(moveExercise(added, 0, -1)).toBe(added);
  expect(original[0]).toBe("My press");
  const draft = {added, elapsed:500, restLeft:0, name:added[0], sets:[], notes:{}, rest:"", goals:{}, drafts:{}};
  expect(personalDraft.parse(draft)).toEqual(draft);
});
