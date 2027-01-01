import type { Food } from "./food";
import { z } from "zod";

const product = z.object({
  product_name: z.string().trim().min(1),
  code: z.string().regex(/^\d{8,14}$/),
  brands: z.union([z.string(), z.array(z.string())]).optional(),
  countries: z.array(z.string()).optional(),
  nutriments: z.record(z.unknown()),
});
export function packaged(raw: unknown): Food | null {
  const parsed = product.safeParse(raw);
  if (!parsed.success) return null;
  const { product_name, brands, code, nutriments: n, countries } = parsed.data;
  const value = (k: string) => {
    const v = n[k + "_100g"];
    return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : NaN;
  };
  const protein = value("proteins"),
    carbs = value("carbohydrates"),
    fat = value("fat"),
    kj = value("energy-kj");
  const kcal = Number.isFinite(value("energy-kcal")) ? value("energy-kcal") : kj / 4.184;
  if (![kcal, protein, carbs, fat].every(Number.isFinite) || kcal > 950 || protein + carbs + fat > 105)
    return null;
  if (Number.isFinite(kj) && Math.abs(kj / 4.184 - kcal) > Math.max(10, kcal * 0.15)) return null;
  const brand = (Array.isArray(brands) ? brands[0] : brands)?.replace(/^xx:/, "");
  return {
    name: [product_name, brand].filter(Boolean).join(" · ").slice(0, 260),
    kcal,
    protein,
    carbs,
    fat,
    code,
    au: countries?.includes("en:australia"),
  };
}
export function matchFoods(rows: (string | number)[][], query: string): Food[] {
  const words = query
    .toLowerCase()
    .replace(/capsicum/g, "pepper")
    .replace(/courgette/g, "zucchini")
    .split(/\s+/);
  return rows
    .filter(([name]) => words.every((w) => String(name).toLowerCase().includes(w)))
    .sort((a, b) => String(a[0]).length - String(b[0]).length)
    .slice(0, 18)
    .map(([name, kcal, protein, carbs, fat]) => ({
      name: String(name),
      kcal: +kcal,
      protein: +protein,
      carbs: +carbs,
      fat: +fat,
    }));
}
