import { expect, it } from "vitest";
import {
  buildWeek,
  eligible,
  modes,
  options,
  profileGear,
  requirements,
} from "@/lib/weekly-plan";
import { safeNext } from "@/lib/auth/redirect";

it.each(modes)(
  "builds distinct equipment-matched %s sessions within the weekly time budget",
  (mode) => {
    for (const minutes of [10, 29, 60, 120])
      for (const days of [1, 3, 7]) {
        const gear = ["Bodyweight", "Dumbbells", "Step"];
        const week = buildWeek({ mode, minutes, days, gear });
        expect(new Set(week.map((s) => s.day)).size).toBe(days);
        for (const { slots } of week) {
          expect(slots.reduce((sum, s) => sum + s.minutes, 0)).toBe(minutes);
          expect(new Set(slots.map((s) => s.move.id)).size).toBe(slots.length);
          if (mode === "Hybrid")
            expect(new Set(slots.map((s) => s.style)).size).toBe(3);
          for (const s of slots) {
            expect(s.move.styles).toContain(s.style);
            expect(
              requirements(s.move).every((item) => gear.includes(item)),
            ).toBe(true);
            if (mode !== "Hybrid") expect(s.style).toBe(mode);
          }
        }
      }
  },
);
it("requires secondary equipment and separates machines", () => {
  expect(
    eligible(["Dumbbells"]).some((m) => m.id === "Dumbbell_Step_Ups"),
  ).toBe(false);
  expect(eligible(["Strength machines"]).some((m) => m.id === "Fan_Bike")).toBe(
    false,
  );
  expect(eligible(options)).toHaveLength(91);
  expect(profileGear(["dumbbells", "bike", "chair"])).toEqual([
    "Dumbbells",
    "Bike",
  ]);
  expect(safeNext("/builder")).toBe("/builder");
});
it("rejects unavailable styles and invalid schedules", () => {
  const p = {
    mode: "Hybrid" as const,
    days: 3,
    minutes: 30,
    gear: ["Bodyweight"],
  };
  expect(() => buildWeek({ ...p, gear: ["Bike"] })).toThrow(/No Strength/);
  expect(() => buildWeek({ ...p, gear: [] })).toThrow();
  expect(() => buildWeek({ ...p, days: 8 })).toThrow();
  expect(() => buildWeek({ ...p, minutes: 10.5 })).toThrow();
  expect(buildWeek(p, 1)).not.toEqual(buildWeek(p));
});

import { fromProfile, recentMovementIds } from "@/lib/plan-preferences";
import { validProfile } from "../fixture";
const profile = {
  ...validProfile,
  updated_at: "",
  onboarding_completed_at: "",
};
it("uses goals, available equipment and experience without relaxing constraints", () => {
  expect(fromProfile(profile)).toMatchObject({
    mode: "Hybrid",
    focus: "Strength",
    level: "beginner",
    minutes: 45,
    days: 3,
  });
  expect(
    fromProfile({
      ...profile,
      primary_goal: "mobility",
      secondary_goal: null,
      fitness_level: "consistent",
    }),
  ).toMatchObject({ focus: "Functional", level: "intermediate" });
  expect(fromProfile({ ...profile, equipment: ["dumbbells"] })).toMatchObject({
    mode: "Strength",
    gear: ["Dumbbells"],
  });
  expect(fromProfile({ ...profile, primary_goal: "fat_loss" })?.focus).toBe(
    "Balanced",
  );
  expect(
    fromProfile({
      ...profile,
      health_status: "limitations_reported",
      health_restrictions: ["knee_pain"],
    }),
  ).toBeNull();
  expect(fromProfile({ ...profile, health_status: "not_reviewed" })).toBeNull();
});
it("honours selected weekdays and allocates the entire time budget to the chosen mix", () => {
  const p = fromProfile(profile)!;
  const schedule = ["Saturday", "Tuesday", "Wednesday"];
  const week = buildWeek({ ...p, schedule });
  expect(week.map((s) => s.day)).toEqual(["Tuesday", "Wednesday", "Saturday"]);
  expect(() =>
    buildWeek({ ...p, schedule: ["Sunday", "Friday", "Friday"] }),
  ).toThrow();
  expect(() =>
    buildWeek({ ...p, schedule: ["Sunday", "Friday", "Other"] }),
  ).toThrow();
  for (const minutes of [10, 17, 31, 50, 75, 120]) {
    for (const focus of ["Strength", "Functional", "HIIT"] as const) {
      for (const { slots } of buildWeek({ ...p, focus, minutes })) {
        expect(slots.reduce((s, b) => s + b.minutes, 0)).toBe(minutes);
        expect(
          slots.every((s) => s.minutes >= 1 && s.move.level === "beginner"),
        ).toBe(true);
        const sum = (tag: string) =>
          slots
            .filter((s) => s.style === tag)
            .reduce((n, s) => n + s.minutes, 0);
        for (const style of modes.slice(0, 3))
          if (style !== focus) expect(sum(focus)).toBeGreaterThan(sum(style));
      }
    }
  }
});
it("omits named movements from new drafts and remixes, using at most three sessions", () => {
  const exclude = recentMovementIds(
    [" hammer curls ", "Pushups", "Pushups", "Plank"].map((exercise_name) => ({
      exercise_set_logs: [{ exercise_name }],
    })),
  );
  expect(exclude.sort()).toEqual(["Hammer_Curls", "Pushups"]);
  for (const variant of [0, 1, 5, 9]) {
    const week = buildWeek({ ...fromProfile(profile)!, exclude }, variant);
    expect(
      week.every((s) =>
        s.slots.every((slot) => !exclude.includes(slot.move.id)),
      ),
    ).toBe(true);
  }
  expect(() =>
    buildWeek({ ...fromProfile(profile)!, gear: ["Bodyweight"], exclude }),
  ).toThrow(/No Strength/);
});
