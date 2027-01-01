import { z } from "zod";
import type { NutritionEntry } from "@/lib/validation/nutrition";

export const slots = ["Breakfast", "Lunch", "Dinner", "Snack"] as const;
export const labels = { kcal: "Calories", protein: "Protein", carbs: "Carbs", fat: "Fat", water: "Water" };
export const keys = Object.keys(labels) as (keyof typeof labels)[];
export const units = { kcal: "kcal", protein: "g", carbs: "g", fat: "g", water: "mL" };
const positive = z.number().positive().max(100000).optional();
export const goals = z
  .object({ kcal: positive, protein: positive, carbs: positive, fat: positive, water: positive })
  .strict();
export type Goals = z.infer<typeof goals>;
const grams = z.number().min(0).max(10000);
export const serving = z.object({
  name: z.string().trim().min(1).max(300),
  protein: grams,
  kcal: z.number().min(0).max(100000).optional(),
  carbs: grams.optional(),
  fat: grams.optional(),
});
export type Serving = z.infer<typeof serving>;
export const recipe = serving.extend({
  ingredients: z.array(serving).max(24).optional(),
  portions: z.number().int().min(1).max(100).optional(),
});
export type Recipe = z.infer<typeof recipe>;
export type Food = Required<Serving> & { code?: string; au?: boolean };
export function portion(f: Serving, factor: number): Serving {
  const scale = (x: number) => Math.round(x * factor * 10) / 10;
  return serving.parse({
    name: f.name,
    protein: scale(f.protein),
    carbs: f.carbs == null ? undefined : scale(f.carbs),
    fat: f.fat == null ? undefined : scale(f.fat),
    kcal: f.kcal == null ? undefined : Math.round(f.kcal * factor),
  });
}
export function combine(items: Serving[], portions = 1) {
  const total = (key: "protein" | "kcal" | "carbs" | "fat") =>
    items.some((f) => f[key] == null) ? undefined : items.reduce((n, f) => n + f[key]!, 0) / portions;
  const rounded = (n?: number) => (n == null ? undefined : Math.round(n * 10) / 10);
  const kcal = total("kcal");
  return {
    protein: rounded(total("protein"))!,
    carbs: rounded(total("carbs")),
    fat: rounded(total("fat")),
    kcal: kcal == null ? undefined : Math.round(kcal),
  };
}
export function asMeal(e: Extract<NutritionEntry, { kind: "meal" }>): Serving {
  return {
    name: e.description,
    protein: e.protein_tenths / 10,
    kcal: e.kcal,
    carbs: e.carb_tenths == null ? undefined : e.carb_tenths / 10,
    fat: e.fat_tenths == null ? undefined : e.fat_tenths / 10,
  };
}
export function summary(entries: NutritionEntry[]) {
  const meals = entries.filter((e) => e.kind === "meal").map(asMeal);
  const value = combine(meals);
  return { ...value, water: entries.reduce((n, e) => n + (e.water_ml ?? 0), 0) };
}
export function shiftDate(day: string, delta: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}
