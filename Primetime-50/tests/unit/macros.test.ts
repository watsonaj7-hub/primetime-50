import { expect, it } from "vitest";
import { ageOn, estimate, monday, weekTotals } from "@/lib/nutrition/macros";
const profile = {
  date_of_birth: "1966-01-02",
  weight_kg: 82,
  height_cm: 175,
  primary_goal: "body_recomposition",
  sex: "male",
  daily_activity: "mostly_seated",
  training_days_per_week: 3,
  preferred_session_minutes: 45,
};
const today = "2027-01-01";
const calc = (patch: Partial<typeof profile> = {}) => estimate({ ...profile, ...patch }, today);
it("uses the birthday in the member's calendar", () => {
  expect(ageOn(profile.date_of_birth, today)).toBe(60);
  expect(ageOn(profile.date_of_birth, "2027-01-02")).toBe(61);
});
it("uses maintenance for recomposition, with a separate training contribution", () => {
  const result = calc()!;
  expect(result.resting).toBe(1619);
  expect(result.training).toBe(66);
  expect(result.maintenance).toBe(2332);
  expect(result.targets).toEqual({ kcal: 2330, protein: 131, fat: 78, carbs: 276 });
  expect(calc({ sex: "female" })?.resting).toBe(1453);
  expect(result.basis).not.toContain(profile.date_of_birth);
});
it.each(["general_fitness", "mobility", "strength", "body_recomposition", "fat_loss", "muscle_gain"])(
  "rounds %s within 2 kcal of the daily estimate",
  (primary_goal) => {
    const { kcal, protein, carbs, fat } = calc({ primary_goal })!.targets;
    expect(Math.abs(kcal - 4 * (protein + carbs) - 9 * fat)).toBeLessThanOrEqual(2);
  },
);
it("bounds the calorie changes and avoids older-adult and lower BMI cuts", () => {
  expect(calc({ primary_goal: "fat_loss" })!.delta).toBe(-233);
  expect(calc({ primary_goal: "muscle_gain" })!.delta).toBe(117);
  expect(calc({ primary_goal: "fat_loss", date_of_birth: "1962-01-01" })!.delta).toBe(0);
  expect(calc({ primary_goal: "fat_loss", weight_kg: 70 })!.delta).toBe(0);
  expect(calc({ primary_goal: "muscle_gain", weight_kg: 100 })!.delta).toBe(0);
});
it.each([
  { sex: "not_specified" },
  { daily_activity: "" },
  { weight_kg: 40 },
  { weight_kg: 140 },
  { date_of_birth: "1940-01-01" },
  { date_of_birth: "2008-12-31" },
  { training_days_per_week: 9 },
])("does not guess or prescribe outside calculator bounds %j", (patch) => {
  expect(calc(patch)).toBeNull();
});
it.each([
  { primary_goal: "strength" },
  { daily_activity: "physical_work" },
  { weight_kg: 83 },
  { preferred_session_minutes: 30 },
  { training_days_per_week: 4 },
])("offers a review after input changes %j", (patch) => {
  expect(calc(patch)!.basis).not.toEqual(calc()!.basis);
});
it("anchors Sunday and Friday in the correct Monday week across a year boundary", () => {
  expect(monday(today)).toBe("2026-12-28");
  expect(monday("2027-01-03")).toBe("2026-12-28");
  expect(monday("2027-01-04")).toBe("2027-01-04");
});
it("retains incomplete nutrients and sums exact tenths independently", () => {
  const first = { day: today, meals: 1, kcal: 800, protein: 401, carbs: 300, fat: 90, water: 1000 };
  const result = weekTotals([first, { ...first, day: "2027-01-02", kcal: null, carbs: null }], {
    kcal: 2000,
    protein: 120.1,
    water: 200,
  });
  expect(result.find((r) => r.key === "protein")).toMatchObject({
    recorded: 80.2,
    target: 840.7,
    left: 760.5,
  });
  expect(result.find((r) => r.key === "kcal")).toMatchObject({ recorded: null, target: 14000, left: null });
  expect(result.find((r) => r.key === "water")).toMatchObject({ recorded: 2000, target: 1400, left: -600 });
  expect(result.find((r) => r.key === "fat")).toMatchObject({ recorded: 18, target: null, left: null });
});
