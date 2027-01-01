"use client";
import { useState, useEffect } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { FoodSearch } from "./food-search";
import type { Cards } from "./nutrition-summary";
import type { NutritionDraft, NutritionController } from "@/lib/client/nutrition";
import { asMeal, combine, recipe, slots, type Serving, type Recipe } from "@/lib/nutrition/food";
import { proteinTenths } from "@/lib/nutrition/records";
import { createClient } from "@/lib/supabase/browser";

function recent(owner: string) {
  return createClient()
    .from("nutrition_entries")
    .select("description,logged_on,protein_tenths,kcal,carb_tenths,fat_tenths")
    .eq("user_id", owner)
    .eq("kind", "meal")
    .order("created_at", { ascending: false })
    .limit(12);
}
export function MealBuilder({
  draft: d,
  controller: c,
  library,
}: {
  draft: NutritionDraft;
  controller: NutritionController;
  library: Cards;
}) {
  const [ingredients, setIngredients] = useState<Serving[]>([]),
    [count, setCount] = useState(1);
  const [info, setInfo] = useState(""),
    [recentMeals, setRecent] = useState<Serving[]>([]);
  const owner = library.cards?.owner;
  useEffect(() => {
    if (!owner) return;
    let active = true;
    void recent(owner).then(({ data }) => {
      if (active && data)
        setRecent(
          data.map((e) =>
            asMeal({
              kind: "meal",
              description: e.description!,
              protein_tenths: e.protein_tenths!,
              kcal: e.kcal ?? undefined,
              carb_tenths: e.carb_tenths ?? undefined,
              fat_tenths: e.fat_tenths ?? undefined,
              logged_on: e.logged_on,
              timezone: d.timezone,
              id: "",
              revision: 0,
              water_ml: null,
            }),
          ),
        );
    });
    return () => {
      active = false;
    };
  }, [owner, d.timezone]);
  function fill(f: Serving) {
    c.edit("description", f.name);
    c.edit("amount", String(f.protein));
    for (const k of ["kcal", "carbs", "fat"] as const) c.edit(k, f[k]?.toString() ?? "");
  }
  function selected(f: Recipe) {
    setIngredients(f.ingredients ?? []);
    setCount(f.portions ?? 1);
    fill(f);
    setInfo("Meal loaded. Check the serving before saving.");
  }
  function update(items: Serving[], portions: number) {
    setInfo("");
    setIngredients(items);
    setCount(portions);
    if (!items.length) {
      for (const k of ["amount", "kcal", "fat", "carbs", "description"] as const) c.edit(k, "");
      return;
    }
    const name =
      !d.description ||
      d.description ===
        ingredients
          .map((i) => i.name)
          .join(" + ")
          .slice(0, 300)
        ? items
            .map((i) => i.name)
            .join(" + ")
            .slice(0, 300)
        : d.description;
    fill({ name, ...combine(items, portions) });
  }
  function current(): Serving {
    if (d.kcal && !/^\d+$/.test(d.kcal)) throw Error();
    return recipe.parse({
      name: d.description,
      protein: proteinTenths(d.amount) / 10,
      kcal: d.kcal ? Number(d.kcal) : undefined,
      carbs: d.carbs ? proteinTenths(d.carbs) / 10 : undefined,
      fat: d.fat ? proteinTenths(d.fat) / 10 : undefined,
    });
  }
  async function favourite() {
    try {
      const value = recipe.parse({ ...current(), ingredients, portions: count });
      if (await library.save(crypto.randomUUID(), value))
        setInfo("Saved to favourites. Save meal to log this serving.");
    } catch {
      setInfo("Enter a meal name, protein and valid amounts first.");
    }
  }
  function add(f: Serving) {
    if (ingredients.length >= 24) {
      setInfo("A recipe can contain up to 24 ingredients.");
      return;
    }
    if (!ingredients.length && (d.description || d.amount || d.kcal || d.carbs || d.fat)) {
      try {
        const first = current();
        update([first, f], 1);
        c.edit("description", (first.name + " + " + f.name).slice(0, 300));
      } catch {
        setInfo("Finish or clear the manual entry before adding a food.");
      }
    } else update([...ingredients, f], count);
  }
  return (
    <>
      <div className="space-y-3 sm:col-span-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Meal type">
          {slots.map((slot) => (
            <Button
              type="button"
              key={slot}
              variant={d.meal_slot === slot ? "default" : "outline"}
              aria-pressed={d.meal_slot === slot}
              onClick={() => c.edit("meal_slot", slot)}
            >
              {slot}
            </Button>
          ))}
        </div>
        {!d.existing && (
          <>
            <details className="rounded-xl border p-3">
              <summary className="cursor-pointer font-semibold">Favourites & recent meals</summary>
              <p className="py-2 text-sm text-muted-foreground">
                Choosing a meal replaces the current draft amounts.
              </p>
              {Object.entries(library.cards?.items ?? {}).map(([id, f]) => (
                <div className="flex items-center gap-2 border-b" key={id}>
                  <button
                    type="button"
                    className="min-h-12 flex-1 text-left font-medium"
                    onClick={() => selected(f)}
                  >
                    ★ {f.name}
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      if (confirm("Remove this favourite?")) void library.save(id);
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              {!Object.keys(library.cards?.items ?? {}).length && (
                <p className="text-sm">Save a meal below to add a favourite.</p>
              )}
              {recentMeals.length > 0 && <h4 className="mt-3 font-semibold">Recent</h4>}
              {recentMeals.map((f, i) => (
                <button
                  type="button"
                  key={i}
                  className="block min-h-11 text-left"
                  onClick={() => selected(f)}
                >
                  {f.name} · {f.protein} g protein
                </button>
              ))}
            </details>
            <FoodSearch add={add} />
            {!!ingredients.length && (
              <div className="rounded-lg bg-muted p-3 space-y-2">
                <strong>Recipe</strong>
                {ingredients.map((f, i) => (
                  <div key={i} className="flex items-center justify-between gap-2">
                    <span>
                      {f.name} · {f.kcal ?? "—"} kcal
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={"Remove ingredient " + (i + 1)}
                      onClick={() =>
                        update(
                          ingredients.filter((_, j) => i !== j),
                          count,
                        )
                      }
                    >
                      ×
                    </Button>
                  </div>
                ))}
                <label className="block">
                  Servings in recipe
                  <select
                    className="ml-2 rounded-lg p-2 bg-background"
                    value={count}
                    onChange={(e) => update(ingredients, Number(e.target.value))}
                  >
                    {Array.from({ length: 100 }, (_, i) => (
                      <option key={i}>{i + 1}</option>
                    ))}
                  </select>
                </label>
                <p className="text-sm">
                  The values below are for one serving. Changing the recipe recalculates them.
                </p>
              </div>
            )}
          </>
        )}
      </div>
      <label className="space-y-1 sm:col-span-2" htmlFor="entry-description">
        <span>Meal description</span>
        <Input
          id="entry-description"
          required
          maxLength={300}
          value={d.description}
          onChange={(e) => c.edit("description", e.target.value)}
        />
      </label>
      {(["kcal", "carbs", "fat"] as const).map((k, i) => (
        <label key={k}>
          {["Calories (kcal)", "Carbs (g)", "Fat (g)"][i]}
          <Input
            placeholder="Optional"
            inputMode={i ? "decimal" : "numeric"}
            type="number"
            min="0"
            max={i ? 10000 : 100000}
            step={i ? "0.1" : "1"}
            value={d[k] ?? ""}
            onChange={(e) => c.edit(k, e.target.value)}
          />
        </label>
      ))}
      <label htmlFor="entry-amount">
        Protein (g)
        <Input
          id="entry-amount"
          required
          inputMode="decimal"
          value={d.amount}
          onChange={(e) => c.edit("amount", e.target.value)}
        />
      </label>
      <div className="sm:col-span-2 space-y-2">
        <Button
          type="button"
          variant="outline"
          disabled={!library.cards || library.busy}
          onClick={() => void favourite()}
        >
          Save to favourites
        </Button>
        <p role="status">{info}</p>
      </div>
    </>
  );
}
