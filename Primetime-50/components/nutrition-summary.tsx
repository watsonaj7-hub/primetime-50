"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Utensils, ArrowUpRight } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { goals, keys, labels, units, recipe, summary, type Goals, type Recipe } from "@/lib/nutrition/food";
import { decodeDay, type NutritionDay } from "@/lib/nutrition/records";
import { MacroPlanner } from "./macro-planner";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function useCards(owner?: string, home = false) {
  const [cards, setCards] = useState<{
    owner: string;
    targets: Goals;
    basis?: string | null;
    items: Record<string, Recipe>;
  }>();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!owner) return;
    let active = true;
    async function load() {
      const query = createClient().from("nutrition_cards").select("slot,details,basis").eq("user_id", owner!);
      const { data, error } = await (home ? query.eq("slot", "goals") : query);
      if (!active) return;
      if (error || !data) throw Error();
      let targets: Goals = {};
      const items: Record<string, Recipe> = {};
      for (const row of data) {
        if (row.slot === "goals") targets = goals.parse(row.details);
        else items[row.slot] = recipe.parse(row.details);
      }
      setCards({ owner: owner!, targets, items, basis: data.find((r) => r.slot === "goals")?.basis });
      setError("");
    }
    void load().catch(() => {
      if (active) setError("Could not load goals or favourites. Reload to retry.");
    });
    return () => {
      active = false;
    };
  }, [owner, home]);
  async function save(slot: string, value?: Goals | Recipe, basis: string | null = null) {
    if (!owner || !cards || busy || owner !== cards.owner) return false;
    setBusy(true);
    setError("");
    try {
      const client = createClient();
      const q = client.from("nutrition_cards");
      const { error } = await (value
        ? q.upsert({ user_id: owner, slot, basis, details: value }).select("slot").single()
        : q.delete().eq("user_id", owner).eq("slot", slot).select("slot").single());
      if (error) throw Error();
      const items = { ...cards.items };
      if (slot === "goals") setCards({ ...cards, basis, targets: goals.parse(value) });
      else {
        if (value) items[slot] = recipe.parse(value);
        else delete items[slot];
        setCards({ ...cards, items });
      }
      return true;
    } catch {
      setError("Could not confirm the change. Reload and check before trying again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { cards: cards?.owner === owner ? cards : undefined, error, busy, save };
}
export type Cards = ReturnType<typeof useCards>;
export function Daily({
  day,
  targets,
  compact = false,
}: {
  day: NutritionDay;
  targets?: Goals;
  compact?: boolean;
}) {
  const totals = summary(day.entries);
  return (
    <section
      aria-label="Saved daily totals"
      className={"grid gap-3 " + (compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 md:grid-cols-4")}
    >
      {keys.map((k) => {
        const n = totals[k],
          target = targets?.[k],
          unit = units[k],
          delta = target && n != null ? Math.round((target - n) * 10) / 10 : null;
        return (
          <div
            className={
              k === "kcal"
                ? "col-span-full flex flex-wrap items-center gap-4 rounded-xl bg-secondary p-4"
                : "rounded-xl bg-background p-3"
            }
            key={k}
          >
            {k === "kcal" && target && n != null && (
              <div
                aria-hidden
                className="week-ring"
                style={{
                  background:
                    "conic-gradient(hsl(var(--accent)) " +
                    Math.min(100, (100 * n) / target) +
                    "%, hsl(var(--muted)) 0)",
                }}
              >
                <strong>{Math.round((100 * n) / target)}%</strong>
              </div>
            )}
            <div className="grow">
              <p className="text-sm font-medium">{labels[k]}</p>
              <p className="tabular-nums">
                <strong className="text-2xl">{n ?? "—"}</strong> {target && <span>/ {target} </span>}
                <span className="text-sm">{unit}</span>
              </p>
              {delta !== null && target && n != null && (
                <>
                  <div
                    role="progressbar"
                    aria-label={labels[k]}
                    aria-valuemax={target}
                    aria-valuemin={0}
                    aria-valuenow={Math.min(n, target)}
                    className="my-2 h-1.5 rounded-full bg-muted"
                  >
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: Math.min(100, (n / target) * 100) + "%" }}
                    />
                  </div>
                  <p className="text-xs">
                    {delta === 0
                      ? "Goal reached"
                      : Math.abs(delta) + " " + unit + (delta > 0 ? " left" : " over")}
                  </p>
                </>
              )}
              {n == null && <p className="text-xs">Missing meal data</p>}
            </div>
          </div>
        );
      })}
    </section>
  );
}
export function GoalEditor({ library }: { library: Cards }) {
  const [preset, setPreset] = useState<Goals>();
  const [open, setOpen] = useState(false),
    [note, setNote] = useState("");
  const { cards, busy, save } = library;
  if (!cards) return null;
  return open ? (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const values = goals.safeParse(
          Object.fromEntries(keys.filter((k) => data.get(k)).map((k) => [k, Number(data.get(k))])),
        );
        if (!values.success) {
          setNote("Use positive goals or leave the field empty.");
          return;
        }
        if (await save("goals", values.data)) {
          setOpen(false);
          setNote("Daily goals saved.");
        }
      }}
    >
      <p className="text-sm sm:col-span-2">
        {preset ? "Review the suggested daily goals." : "Set your own daily goals."} Leave any field blank to
        remove its goal. Changes apply across all days.
      </p>
      {keys.map((k) => (
        <label key={k}>
          {labels[k]} ({units[k]})
          <Input
            name={k}
            type="number"
            step={units[k] === "g" ? 0.1 : 1}
            min={units[k] === "g" ? 0.1 : 1}
            max={100000}
            defaultValue={(preset ?? cards.targets)[k]}
          />
        </label>
      ))}
      <div className="flex gap-2 items-end">
        <Button disabled={busy}>Save goals</Button>
        <Button disabled={busy} type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
      <p role="status">{note}</p>
    </form>
  ) : (
    <div className="flex flex-wrap gap-3 items-center">
      <MacroPlanner
        key={cards.owner}
        library={library}
        customise={(g) => {
          setPreset(g);
          setNote("");
          setOpen(true);
        }}
      />
      <Button
        variant="outline"
        onClick={() => {
          setPreset(undefined);
          setOpen(true);
          setNote("");
        }}
      >
        {Object.keys(cards.targets).length ? "Edit daily goals" : "Set daily goals"}
      </Button>
      <span role="status">{note}</span>
    </div>
  );
}
export function HomeNutrition({ owner, day }: { owner: string; day: string }) {
  const { cards } = useCards(owner, true);
  const [data, set] = useState<NutritionDay | null>();
  useEffect(() => {
    let active = true;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    async function load() {
      const r = await fetch("/api/nutrition?day=" + day + "&timezone=" + encodeURIComponent(zone), {
        cache: "no-store",
      });
      if (!r.ok) throw Error();
      const saved = decodeDay(await r.json(), day, zone);
      if (active && (await createClient().auth.getUser()).data.user?.id === owner && active) set(saved);
    }
    void load().catch(() => {
      if (active) set(null);
    });
    return () => {
      active = false;
    };
  }, [owner, day]);
  return (
    <section className="panel space-y-4">
      <h2>
        <Utensils />
        Nutrition today
      </h2>
      {data ? (
        <Daily day={data} targets={cards?.targets} compact />
      ) : (
        <p>{data === null ? "Nutrition totals unavailable." : "Loading totals…"}</p>
      )}
      <Link href="/nutrition" className="inline-flex gap-2 font-semibold text-accent">
        Log a meal or water <ArrowUpRight size={18} />
      </Link>
    </section>
  );
}
