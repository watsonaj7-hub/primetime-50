import { expect, it } from "vitest";
import { draftExample } from "@/lib/draft-examples";
import { eligible, options, type Style } from "@/lib/weekly-plan";

it("uses the current movement and style for sample targets", () => {
  function sample(id: string, style: Style, minutes = 10) {
    const move = eligible(options).find((m) => m.id === id)!;
    return draftExample({ move, minutes, style });
  }
  expect(sample("Barbell_Bench_Press_-_Medium_Grip", "Strength")).toBe(
    "3 sets × 8 reps · 90 sec rest between sets",
  );
  expect(sample("Split_Squat_with_Dumbbells", "Functional")).toContain(
    "2 sets × 6 reps per side",
  );
  expect(sample("Plank", "Functional")).toContain("2 sets × 20 sec");
  expect(sample("Sled_Push", "HIIT", 2)).toBe(
    "1 round × 20 sec work + 40 sec recovery",
  );
  expect(sample("Sled_Push", "Functional", 2)).toBe("1 set × 20 sec");
});
