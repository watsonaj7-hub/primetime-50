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
