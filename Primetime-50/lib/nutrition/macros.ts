import { z } from "zod";
import { activities, primaryGoals } from "@/lib/validation/profile";
import { keys, shiftDate, type Goals } from "./food";
import type { Database } from "@/lib/db/database.types";

export const inputs = z.object({
  date_of_birth: z.string().date(),
  sex: z.enum(["male", "female"]),
  height_cm: z.number().min(100).max(250),
  weight_kg: z.number().min(25).max(350),
  primary_goal: z.enum(primaryGoals),
  daily_activity: z.enum(activities),
  training_days_per_week: z.number().int().min(1).max(7),
  preferred_session_minutes: z.number().int().min(10).max(120),
});
export type Inputs = z.infer<typeof inputs>;
export const factors = { mostly_seated: 1.4, on_my_feet: 1.55, physical_work: 1.7 };
export function ageOn(born: string, today: string) {
  return Number(today.slice(0, 4)) - Number(born.slice(0, 4)) - (today.slice(5) < born.slice(5) ? 1 : 0);
}
// These are transparent product defaults, not measured metabolic rates.
// Mifflin et al. (1990), PMID 2305711. Activity excludes planned training.
export function estimate(raw: unknown, today: string) {
  const parsed = inputs.safeParse(raw);
  if (!parsed.success || !z.string().date().safeParse(today).success) return null;
  const p = parsed.data,
    age = ageOn(p.date_of_birth, today),
    kg = p.weight_kg,
    goal = p.primary_goal;
  const bmi = kg / (p.height_cm / 100) ** 2;
  if (age < 19 || age > 78 || bmi < (age >= 65 ? 22 : 18.5) || bmi >= 40) return null;
  const resting = 10 * kg + 6.25 * p.height_cm - 5 * age + (p.sex === "male" ? 5 : -161);
  const training = Math.min(300, (2.5 * kg * p.training_days_per_week * p.preferred_session_minutes) / 420);
  const maintenance = resting * factors[p.daily_activity] + training;
  // No automatic calorie reduction for older adults or those below BMI 25.
  const reduce = goal === "fat_loss" && age < 65 && bmi >= 25;
  const delta = reduce
    ? -Math.min(300, maintenance * 0.1)
    : goal === "muscle_gain" && bmi < 30
      ? Math.min(150, maintenance * 0.05)
      : 0;
  const kcal = Math.round((maintenance + delta) / 10) * 10;
  if (kcal < 1500 || kcal > 4500 || kcal <= resting) return null;
  const gPerKg =
    age >= 65
      ? 1.2
      : ["muscle_gain", "body_recomposition", "strength"].includes(goal)
        ? 1.6
        : goal === "fat_loss"
          ? 1.4
          : 1.2;
  const protein = Math.round(Math.min((kcal * 0.245) / 4, Math.max((kcal * 0.15) / 4, gPerKg * kg)));
  if (protein < kg || protein > 2 * kg) return null;
  const fat = Math.round((kcal * 0.3) / 9),
    carbs = Math.round((kcal - protein * 4 - fat * 9) / 4);
  const targets = { kcal, protein, carbs, fat };
  // Save only a change key for derived inputs, never the date of birth.
  const basis = JSON.stringify([
    1,
    age,
    kg,
    p.height_cm,
    p.sex,
    goal,
    p.daily_activity,
    p.training_days_per_week,
    p.preferred_session_minutes,
  ]);
  return {
    targets,
    basis,
    age,
    resting: Math.round(resting),
    maintenance: Math.round(maintenance),
    training: Math.round(training),
    delta: Math.round(delta),
    p,
  };
}
export type WeekRow = Database["public"]["Functions"]["nutrition_week"]["Returns"][number];
export function monday(day: string) {
  return shiftDate(day, -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7));
}
export function weekTotals(rows: WeekRow[], targets: Goals) {
  return keys.map((k) => {
    const divisor = k === "kcal" || k === "water" ? 1 : 10;
    const recorded = rows.some((row) => row[k] == null)
      ? null
      : rows.reduce((sum, row) => sum + (row[k] ?? 0), 0) / divisor;
    const target = targets[k] == null ? null : Math.round(targets[k]! * 70) / 10;
    return {
      key: k,
      recorded,
      target,
      left: recorded == null || target == null ? null : Math.round((target - recorded) * 10) / 10,
    };
  });
}
