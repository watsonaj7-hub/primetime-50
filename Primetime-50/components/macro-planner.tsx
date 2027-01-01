"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Calculator } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { dateInZone } from "@/lib/nutrition/records";
import { estimate, factors, monday, weekTotals, type WeekRow } from "@/lib/nutrition/macros";
import { labels, units, shiftDate, type Goals } from "@/lib/nutrition/food";
import { Button } from "./ui/button";
import type { Cards } from "./nutrition-summary";

async function loadInputs(owner: string) {
  const client = createClient();
  const today = dateInZone(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [profile, reading] = await Promise.all([
    client
      .from("profiles")
      .select(
        "sex,date_of_birth,height_cm,weight_kg,primary_goal,training_days_per_week,preferred_session_minutes,daily_activity,unit_system",
      )
      .eq("user_id", owner)
      .maybeSingle(),
    client
      .from("body_metrics")
      .select("measured_on,weight_kg")
      .eq("user_id", owner)
      .not("weight_kg", "is", null)
      .lte("measured_on", today)
      .order("measured_on", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (profile.error || reading.error) throw Error();
  const p = profile.data;
  const weight = reading.data?.weight_kg ?? p?.weight_kg;
  const plan = estimate({ ...p, weight_kg: weight }, today);
  const missing = [
    !p?.daily_activity && "daily activity outside workouts",
    (!p?.sex || p.sex === "not_specified") && "sex for the calculation",
    (!p?.date_of_birth || !p?.height_cm || !weight || !p?.primary_goal) && "profile details",
  ].filter(Boolean);
  return {
    plan,
    missing,
    source: reading.data ? "Progress · " + reading.data.measured_on : "Profile",
    imperial: p?.unit_system === "imperial",
  };
}
type Snapshot = Awaited<ReturnType<typeof loadInputs>>;
export function MacroPlanner({ library, customise }: { library: Cards; customise: (g: Goals) => void }) {
  const { cards, busy, save } = library,
    owner = cards?.owner;
  const [data, setData] = useState<Snapshot | null>(),
    [open, setOpen] = useState(false),
    [confirmed, confirm] = useState(false),
    [note, message] = useState(""),
    [checking, check] = useState(false);
  useEffect(() => {
    if (!owner) return;
    let active = true;
    void loadInputs(owner).then(
      (result) => {
        if (active) setData(result);
      },
      () => {
        if (active) setData(null);
      },
    );
    return () => {
      active = false;
    };
  }, [owner]);
  if (!cards || !owner) return null;
  const plan = data?.plan;
  const changed = cards.basis && plan?.basis !== cards.basis && data;
  const proposed = { ...cards.targets, ...plan?.targets };
  async function apply() {
    if (!confirmed || !plan || !owner || checking || busy) return;
    check(true);
    try {
      const fresh = await loadInputs(owner);
      if (fresh.plan?.basis !== plan.basis) {
        setData(fresh);
        confirm(false);
        message("Your inputs changed. Check the updated estimate.");
        return;
      }
      if (await save("goals", proposed, plan.basis)) {
        setOpen(false);
        confirm(false);
        message("Targets applied. Your water goal is unchanged.");
      }
    } catch {
      message("Could not recheck your profile. No changes saved.");
    } finally {
      check(false);
    }
  }
  return (
    <div className="space-y-3">
      {changed && (
        <p className="text-sm font-semibold text-accent">
          Your calculation inputs have changed. Review your targets when ready.
        </p>
      )}
      {!open ? (
        <Button
          variant="secondary"
          onClick={() => {
            setOpen(true);
            message("");
          }}
        >
          <Calculator size={18} />
          {changed ? "Recalculate macros" : "Calculate my macros"}
        </Button>
      ) : (
        <section className="rounded-xl border border-accent/40 p-4 space-y-4">
          <h2 className="text-xl font-bold">Your macro estimate</h2>
          {data === undefined ? (
            <p>Checking your profile…</p>
          ) : data === null ? (
            <p>Could not load your profile or measurements. Reload to try again.</p>
          ) : data.missing.length ? (
            <p>
              Complete {data.missing.join(" and ")} in{" "}
              <Link className="underline text-accent" href="/settings">
                Settings
              </Link>{" "}
              to calculate. You can also set goals manually.
            </p>
          ) : !plan ? (
            <p>
              Your details are outside the limits for automatic estimates. Ask an accredited practising
              dietitian for individual targets and set them manually.
            </p>
          ) : (
            <>
              <div className="text-sm space-y-1">
                <h3 className="font-semibold capitalize text-accent">
                  {plan.p.primary_goal.replaceAll("_", " ")}
                </h3>
                <p>
                  {data.imperial
                    ? (plan.p.weight_kg * 2.20462262).toFixed(1) + " lb"
                    : plan.p.weight_kg + " kg"}{" "}
                  · {data.source} · Age {plan.age}
                </p>
                <p>
                  {plan.p.daily_activity.replaceAll("_", " ")} · {plan.p.training_days_per_week} sessions ×{" "}
                  {plan.p.preferred_session_minutes} min/week
                </p>
                <p>
                  Estimated maintenance {plan.maintenance} kcal/day.{" "}
                  {plan.delta === 0
                    ? "Using maintenance calories."
                    : plan.delta < 0
                      ? "Small reduction for fat loss."
                      : "Small increase for muscle gain."}
                </p>
                {plan.p.primary_goal === "fat_loss" && plan.delta === 0 && (
                  <p>
                    Calorie cuts are disabled from age 65 or below a BMI of 25. Discuss weight loss with a
                    dietitian.
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {(["kcal", "protein", "carbs", "fat"] as const).map((k) => (
                  <div key={k} className="bg-background p-3 rounded-lg">
                    <p className="text-sm">{labels[k]}</p>
                    <strong className="text-lg">
                      {plan.targets[k]} {units[k]}
                    </strong>
                    <p className="text-sm">
                      {plan.targets[k] * 7} {units[k]}/week
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Current daily goal {cards.targets[k] ?? "—"}
                    </p>
                  </div>
                ))}
              </div>
              <details className="text-sm space-y-2">
                <summary className="cursor-pointer font-semibold">How this estimate works</summary>
                <p>
                  Mifflin–St Jeor resting estimate of {plan.resting} kcal × {factors[plan.p.daily_activity]}{" "}
                  for daily activity, plus about {plan.training} kcal per day for planned training. Training
                  assumes 2.5 additional kcal per kg per hour, averaged over seven days and capped at 300 kcal
                  per day.
                </p>
                <p>
                  Fat loss reduces maintenance by up to 10% or 300 kcal. Muscle gain adds up to 5% or 150 kcal
                  below BMI 30. Other goals use maintenance. Calories round to the nearest 10.
                </p>
                <p>
                  Protein starts at 1.2–1.6 g/kg based on goal and age and is adjusted to about 15–25% of
                  calories. Fat uses about 30% and carbs use the balance. These are app estimates. Actual
                  needs vary.
                </p>
                <p>
                  Automatic estimates cover ages 19–78 and BMI from 18.5 (22 from age 65) to under 40. Further
                  energy and protein checks apply.
                </p>
              </details>
              <p className="text-sm">
                If you have kidney disease, diabetes requiring medication, recent unintended weight loss, an
                eating disorder, pregnancy, breastfeeding or specific dietary needs, use clinician-guided
                goals instead.
              </p>
              <label className="flex gap-3 items-start">
                <input
                  type="checkbox"
                  className="mt-1 size-5 shrink-0 accent-primary"
                  checked={confirmed}
                  onChange={(e) => confirm(e.target.checked)}
                />
                I’ve reviewed the estimate and none of these situations apply to me.
              </label>
              <div className="flex flex-wrap gap-2">
                <Button disabled={!confirmed || busy || checking} onClick={() => void apply()}>
                  Apply recommended targets
                </Button>
                <Button
                  disabled={!confirmed || busy || checking}
                  variant="outline"
                  onClick={() => customise(proposed)}
                >
                  Customise my targets
                </Button>
              </div>
            </>
          )}
          <Button
            disabled={busy || checking}
            variant="ghost"
            onClick={() => {
              setOpen(false);
              confirm(false);
              message("");
            }}
          >
            Keep current targets
          </Button>
        </section>
      )}
      {note && <p role="status">{note}</p>}
    </div>
  );
}

export function NutritionWeek({
  day,
  zone,
  targets,
  owner,
}: {
  day: string;
  zone: string;
  targets: Goals;
  owner: string;
}) {
  const [rows, set] = useState<WeekRow[] | null>();
  const start = monday(day);
  useEffect(() => {
    let active = true;
    async function load() {
      const db = createClient();
      const { data, error } = await db.rpc("nutrition_week", { start_day: start, zone_name: zone });
      if (error || !data || (await db.auth.getUser()).data.user?.id !== owner) throw Error();
      if (active) set(data);
    }
    void load().catch(() => {
      if (active) set(null);
    });
    return () => {
      active = false;
    };
  }, [owner, start, zone]);
  if (!rows)
    return (
      <p role="status">
        {rows === null ? "Weekly totals unavailable. Reload to retry." : "Loading your week…"}
      </p>
    );
  const totals = weekTotals(rows, targets);
  const formatted = (date: string) =>
    new Date(date + "T12:00:00Z").toLocaleDateString("en-AU", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  return (
    <section aria-label="Weekly nutrition" className="space-y-3">
      <h2 className="font-bold text-xl">
        {formatted(start)} – {formatted(shiftDate(start, 6))}
      </h2>
      <p>
        {rows.filter((r) => r.meals > 0).length} of 7 days with meals ·{" "}
        {rows.filter((r) => r.water > 0).length} with water
      </p>
      <div className="grid grid-cols-7 gap-1">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name, i) => {
          const date = shiftDate(start, i),
            row = rows.find((r) => r.day === date);
          return (
            <div
              key={name}
              className={
                "rounded-lg text-center py-2 text-xs " +
                (row?.meals ? "bg-secondary text-secondary-foreground" : "bg-muted")
              }
            >
              <p>{name}</p>
              <strong>{row?.meals ? (row.kcal ?? "?") : "—"}</strong>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Daily kcal · A dash means no meals logged. A question mark means some calories are missing.
      </p>
      {totals.map(({ key: k, recorded, target, left }) => (
        <div key={k} className="rounded-xl bg-background p-3 space-y-1">
          <div className="flex flex-wrap gap-2 justify-between">
            <strong>{labels[k]}</strong>
            <span>
              {recorded ?? "Incomplete"}
              {target != null ? " / " + target : ""} {units[k]}
            </span>
          </div>
          {left != null && recorded != null && target != null ? (
            <>
              <div className="h-2 bg-muted rounded-full">
                <div
                  className="h-full bg-accent rounded-full"
                  style={{ width: Math.min(100, (100 * recorded) / target) + "%" }}
                />
              </div>
              <p className="text-sm">
                {left === 0
                  ? "Goal reached"
                  : Math.abs(left) + " " + units[k] + (left > 0 ? " left this week" : " over this week")}
              </p>
            </>
          ) : (
            <p className="text-sm">
              {recorded == null ? "One or more meals are missing this value." : "No goal set"}
            </p>
          )}
        </div>
      ))}
      <p className="text-sm text-muted-foreground">
        Current daily goals × 7. Totals include only logged entries for this timezone. Unlogged meals can
        inflate the balance. No need to catch up on missed days.
      </p>
    </section>
  );
}
