import { it, expect } from "vitest";
import { portion, combine, shiftDate, summary, goals } from "@/lib/nutrition/food";
import { matchFoods, packaged } from "@/lib/nutrition/catalogue";
import { nutritionEntry } from "@/lib/validation/nutrition";
import foods from "@/app/api/foods/usda.json";
const meal = {
  id: "11111111-1111-4111-8111-111111111111",
  kind: "meal" as const,
  logged_on: "2027-01-01",
  timezone: "Australia/Melbourne",
  description: "Breakfast",
  protein_tenths: 112,
  water_ml: null,
  revision: 0,
};
it("keeps missing macros distinct from zero", () => {
  expect(summary([meal])).toMatchObject({ protein: 11.2, kcal: undefined, carbs: undefined, fat: undefined });
  expect(summary([{ ...meal, kcal: 0, carb_tenths: 0, fat_tenths: 0 }])).toMatchObject({
    kcal: 0,
    carbs: 0,
    fat: 0,
  });
});
it("scales grams and splits recipes into servings", () => {
  const half = portion({ name: "Test", kcal: 150, protein: 15, carbs: 10, fat: 2 }, 0.5);
  expect(combine([half, half], 2)).toEqual({ kcal: 75, protein: 7.5, carbs: 5, fat: 1 });
});
it("rejects conflicting and incomplete product labels", () => {
  const n = { "energy-kcal_100g": 150, proteins_100g: 15, carbohydrates_100g: 10, fat_100g: 2 };
  const data = { code: "12345678", product_name: "Test", countries: ["en:australia"], nutriments: n };
  expect(packaged(data)?.au).toBe(true);
  expect(packaged({ ...data, nutriments: { ...n, "energy-kj_100g": 50 } })).toBeNull();
  expect(packaged({ ...data, nutriments: { ...n, fat_100g: null } })).toBeNull();
});
it("finds common foods regardless of word order", () => {
  expect(matchFoods(foods, "breast chicken").length).toBeGreaterThan(0);
});
it("checks limits and optional goals", () => {
  expect(goals.safeParse({}).success).toBe(true);
  expect(goals.safeParse({ kcal: -1 }).success).toBe(false);
  expect(nutritionEntry.safeParse({ ...meal, kcal: 12.1 }).success).toBe(false);
  expect(nutritionEntry.safeParse({ ...meal, meal_slot: "Lunch", fat_tenths: 2 }).success).toBe(true);
});
it("navigates dates over month and year boundaries", () => {
  expect(shiftDate("2027-01-01", -1)).toBe("2026-12-31");
  expect(shiftDate("2028-02-28", 1)).toBe("2028-02-29");
});
