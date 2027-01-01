"use client";
import { NutritionWeek } from "./macro-planner";
import { Daily, GoalEditor, useCards } from "./nutrition-summary";
import { MealBuilder } from "./meal-builder";
import { nutritionQuery } from "@/lib/validation/nutrition";
import { shiftDate } from "@/lib/nutrition/food";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/browser";
import { NutritionController, type NutritionState } from "@/lib/client/nutrition";
import { dateInZone } from "@/lib/nutrition/records";

// Exported production view permits a synthetic, provider-free rendered fixture.
export function NutritionView({
  state: s,
  controller: c,
  owner,
}: {
  owner?: string;
  state: NutritionState;
  controller: NutritionController;
}) {
  const [weekly, setWeekly] = useState(false);
  const [day, setDay] = useState(s.day),
    [zone, setZone] = useState(s.timezone);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const form = useRef<HTMLDivElement>(null),
    draft = s.draft;
  const draftId = draft?.id;
  useEffect(() => {
    setDay(s.day);
    setZone(s.timezone);
    setConfirmDelete(null);
  }, [s.day, s.timezone]);
  useEffect(() => {
    if (draftId) form.current?.scrollIntoView({ block: "start" });
  }, [draftId]);
  const library = useCards(s.status === "signedOut" ? undefined : owner);
  const locked = s.busy || !!draft || !!s.pending;
  function newMeal() {
    c.newEntry("meal");
    const h = new Date().getHours();
    c.edit("meal_slot", h < 11 ? "Breakfast" : h < 15 ? "Lunch" : h < 18 ? "Snack" : "Dinner");
  }
  const blocked = s.busy || s.status === "signedOut";
  return (
    <div className="min-w-0 space-y-6 break-words [overflow-wrap:anywhere]">
      <Card>
        <CardHeader>
          <h1 className="text-3xl font-bold">Nutrition log</h1>
          <p className="text-muted-foreground">Track your meals and water against your own daily goals.</p>
        </CardHeader>
        <CardContent className="space-y-4" aria-busy={s.busy}>
          {owner && s.status !== "signedOut" && (
            <div className="flex gap-2">
              <Button
                variant={!weekly ? "secondary" : "ghost"}
                aria-pressed={!weekly}
                onClick={() => setWeekly(false)}
              >
                Daily
              </Button>
              <Button
                variant={weekly ? "secondary" : "ghost"}
                aria-pressed={weekly}
                onClick={() => setWeekly(true)}
              >
                Weekly
              </Button>
            </div>
          )}
          {nutritionQuery.safeParse({ day: s.day, timezone: s.timezone }).success && (
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="outline"
                disabled={locked || s.day <= (weekly ? "1900-01-07" : "1900-01-01")}
                aria-label={weekly ? "Previous week" : "Previous day"}
                onClick={() => void c.load(shiftDate(s.day, weekly ? -7 : -1), s.timezone)}
              >
                ←
              </Button>
              <button
                className="font-bold"
                disabled={locked}
                onClick={() => void c.load(dateInZone(new Date(), s.timezone), s.timezone)}
              >
                {s.day === dateInZone(new Date(), s.timezone) ? "Today" : "Go to today"}
                <span className="block text-sm text-muted-foreground">{s.day}</span>
              </button>
              <Button
                variant="outline"
                disabled={locked || s.day >= (weekly ? "2100-12-25" : "2100-12-31")}
                aria-label={weekly ? "Next week" : "Next day"}
                onClick={() => void c.load(shiftDate(s.day, weekly ? 7 : 1), s.timezone)}
              >
                →
              </Button>
            </div>
          )}
          <details>
            <summary className="cursor-pointer text-sm text-muted-foreground">
              Date &amp; Timezone · {s.timezone}
            </summary>
            <p className="text-sm text-muted-foreground" id="nutrition-date-policy">
              Each entry belongs to its saved calendar date and IANA timezone. Totals include only the
              selected date and timezone, from midnight to the next midnight there, including daylight saving
              changes. Changing your device timezone does not move saved entries. Protein uses grams (g),
              water uses millilitres (mL).
            </p>
            <form
              className="grid items-end gap-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                void c.load(day, zone);
              }}
              aria-describedby="nutrition-date-policy"
            >
              <label className="min-w-0 space-y-1" htmlFor="nutrition-day">
                <span>Date</span>
                <Input
                  id="nutrition-day"
                  type="date"
                  min="1900-01-01"
                  max="2100-12-31"
                  required
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                  disabled={blocked || !!draft || !!s.pending}
                />
              </label>
              <label className="min-w-0 space-y-1" htmlFor="nutrition-zone">
                <span>Timezone</span>
                <Input
                  id="nutrition-zone"
                  required
                  maxLength={100}
                  value={zone}
                  placeholder="Australia/Melbourne"
                  onChange={(e) => setZone(e.target.value)}
                  disabled={blocked || !!draft || !!s.pending}
                />
              </label>
              <Button variant="outline" disabled={blocked || !!draft || !!s.pending} type="submit">
                Show saved day
              </Button>
            </form>
          </details>
          <p role="status" aria-live="polite">
            {s.message}
          </p>
          {s.delayed && (
            <p role="status">
              Still waiting for the saved records. Your input is retained; avoid submitting another change.
            </p>
          )}
          {s.error && <p role="alert">{s.error}</p>}
          {s.status === "signedOut" ? (
            <Button asChild>
              <Link href="/login?next=/app/nutrition">Sign in to view nutrition</Link>
            </Button>
          ) : (
            <div className="flex flex-wrap gap-3">
              {s.error && (
                <Button variant="outline" disabled={s.busy} onClick={() => void c.load(s.day, s.timezone)}>
                  Reload saved entries
                </Button>
              )}
              {s.pending && (
                <Button disabled={s.busy} onClick={() => void c.retry()}>
                  Retry same change
                </Button>
              )}
              {s.acknowledged && s.saved && (
                <Button variant="outline" disabled={s.busy} onClick={() => c.useCurrentSaved()}>
                  Use current saved entries and discard local input
                </Button>
              )}
            </div>
          )}
          {s.pending && (
            <p>
              The result of this change is not fully confirmed. Retry keeps its original identity and cannot
              add it twice. Inputs are locked until confirmed. If you leave this page, reload and inspect
              saved entries before entering anything again.
            </p>
          )}
          {s.saved &&
            (weekly && owner ? (
              <NutritionWeek
                key={owner + s.day + s.timezone}
                owner={owner}
                day={s.day}
                zone={s.timezone}
                targets={library.cards?.targets ?? {}}
              />
            ) : (
              <Daily day={s.saved} targets={library.cards?.targets} />
            ))}
          {library.error && <p role="alert">{library.error}</p>}
          <GoalEditor library={library} />
        </CardContent>
      </Card>
      {s.status !== "signedOut" && (
        <Card>
          <CardHeader>
            <h2 className="text-2xl font-bold">Meal and water entries{weekly ? " · " + s.day : ""}</h2>
            <p className="text-muted-foreground">
              Search for a food or enter a meal manually. Missing values stay unrecorded.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <Button disabled={blocked || !!draft || !!s.pending || s.status !== "ready"} onClick={newMeal}>
                Add meal
              </Button>
              <Button
                disabled={blocked || !!draft || !!s.pending || s.status !== "ready"}
                onClick={() => c.newEntry("water")}
              >
                Add water
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {[250, 500, 1000].map((v) => (
                <Button
                  key={v}
                  variant="secondary"
                  disabled={locked || s.status !== "ready"}
                  onClick={() => {
                    c.newEntry("water");
                    c.edit("amount", String(v));
                    void c.save();
                  }}
                >
                  + {v === 1000 ? "1 L" : v + " mL"}
                </Button>
              ))}
            </div>
            {/* Stable labels are also visible while the initial owned read is loading. */}
            <p className="text-sm text-muted-foreground">Meal description · Protein (g) · Water (mL)</p>
            {draft && (
              <div ref={form} className="scroll-mt-24 rounded-[8px] border p-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void c.save();
                  }}
                >
                  <fieldset
                    className="grid min-w-0 gap-4 sm:grid-cols-2"
                    disabled={blocked || !!s.pending || library.busy}
                  >
                    <h3 className="sm:col-span-2 text-xl font-bold">
                      {draft.existing ? "Edit" : "New"} {draft.kind === "meal" ? "meal" : "water entry"}
                    </h3>
                    {draft.kind === "meal" ? (
                      <MealBuilder key={draft.id} draft={draft} controller={c} library={library} />
                    ) : (
                      <label htmlFor="entry-amount">
                        Water (mL)
                        <Input
                          id="entry-amount"
                          required
                          inputMode="numeric"
                          value={draft.amount}
                          onChange={(e) => c.edit("amount", e.target.value)}
                        />
                      </label>
                    )}
                    <p id="entry-precision" className="self-center text-sm text-muted-foreground">
                      {draft.kind === "meal"
                        ? "Use grams with up to one decimal place, including zero."
                        : "Use whole millilitres, greater than zero."}
                    </p>
                    <label className="space-y-1" htmlFor="entry-day">
                      <span>Entry date</span>
                      <Input
                        id="entry-day"
                        type="date"
                        required
                        min="1900-01-01"
                        max="2100-12-31"
                        value={draft.logged_on}
                        disabled={blocked || !!s.pending}
                        onChange={(e) => c.edit("logged_on", e.target.value)}
                      />
                    </label>
                    <label className="space-y-1 min-w-0" htmlFor="entry-zone">
                      <span>Entry timezone</span>
                      <Input
                        id="entry-zone"
                        required
                        maxLength={100}
                        value={draft.timezone}
                        disabled={blocked || !!s.pending}
                        onChange={(e) => c.edit("timezone", e.target.value)}
                      />
                    </label>
                    <p className="sm:col-span-2 text-sm">
                      Changing the entry date or timezone moves it to that saved day’s totals. The current day
                      will be reloaded after saving.
                    </p>
                    <div className="sm:col-span-2 flex flex-wrap gap-3">
                      <Button type="submit" disabled={blocked || !!s.pending}>
                        Save {draft.kind === "meal" ? "meal" : "water"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={blocked || !!s.pending}
                        onClick={() => c.cancel()}
                      >
                        Discard unsaved changes
                      </Button>
                    </div>
                  </fieldset>
                </form>
              </div>
            )}
            {s.saved?.entries.length === 0 && (
              <p>No entries saved for this date and timezone. Add a meal or water entry to begin.</p>
            )}
            {s.saved && (
              <ul aria-label="Saved nutrition entries" className="space-y-3">
                {s.saved.entries.map((e) => (
                  <li key={e.id} className="min-w-0 rounded-[8px] border bg-background p-4">
                    {e.kind === "meal" && (
                      <p className="text-sm font-semibold text-accent">
                        {e.meal_slot ?? "Meal"} · {e.kcal ?? "—"} kcal ·{" "}
                        {e.carb_tenths == null ? "—" : e.carb_tenths / 10} g carbs ·{" "}
                        {e.fat_tenths == null ? "—" : e.fat_tenths / 10} g fat
                      </p>
                    )}
                    <h3 className="font-semibold">{e.kind === "meal" ? e.description : "Water"}</h3>
                    <p>
                      {e.kind === "meal" ? `${e.protein_tenths / 10} g protein` : `${e.water_ml} mL water`}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {e.logged_on} · {e.timezone} · Saved revision {e.revision}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      <Button
                        variant="outline"
                        disabled={blocked || !!draft || !!s.pending}
                        aria-label={`Edit ${e.kind} entry ${e.id}`}
                        onClick={() => c.open(e.id)}
                      >
                        Edit
                      </Button>
                      {e.kind === "meal" && (
                        <Button
                          variant="secondary"
                          disabled={locked}
                          onClick={() => {
                            newMeal();
                            c.edit("description", e.description);
                            c.edit("amount", String(e.protein_tenths / 10));
                            c.edit("kcal", String(e.kcal ?? ""));
                            c.edit("carbs", e.carb_tenths == null ? "" : String(e.carb_tenths / 10));
                            c.edit("fat", e.fat_tenths == null ? "" : String(e.fat_tenths / 10));
                            c.edit("logged_on", dateInZone(new Date(), s.timezone));
                            if (e.meal_slot) c.edit("meal_slot", e.meal_slot);
                          }}
                        >
                          Copy to today
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        disabled={blocked || !!draft || !!s.pending}
                        aria-label={`Delete ${e.kind} entry ${e.id}`}
                        onClick={() => setConfirmDelete(e.id)}
                      >
                        Delete
                      </Button>
                    </div>
                    {confirmDelete === e.id && (
                      <div className="mt-3 space-y-3">
                        <p>Delete this saved entry? This removes it from its saved day’s totals.</p>
                        <div className="flex flex-wrap gap-3">
                          <Button
                            disabled={blocked || !!draft || !!s.pending}
                            onClick={() => {
                              setConfirmDelete(null);
                              void c.remove(e.id);
                            }}
                          >
                            Confirm delete
                          </Button>
                          <Button variant="outline" onClick={() => setConfirmDelete(null)}>
                            Keep entry
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
export function NutritionPanel({ userId }: { userId?: string } = {}) {
  const [owner, setOwner] = useState(userId);
  const identity = useRef(userId),
    [lifecycle] = useState(() => ({ generation: 0 }));
  const [controller] = useState(
    () =>
      new NutritionController(
        (...args) => fetch(...args),
        async () => {
          const generation = lifecycle.generation;
          const { data, error } = await createClient().auth.getUser();
          if (generation !== lifecycle.generation || error || !data.user) return false;
          if (identity.current === undefined) identity.current = data.user.id;
          if (identity.current === data.user.id) setOwner(data.user.id);
          return identity.current === data.user.id;
        },
      ),
  );
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => {
    lifecycle.generation++;
    identity.current = userId;
    controller.activate();
    let subscription: { unsubscribe: () => void } | undefined;
    try {
      subscription = createClient().auth.onAuthStateChange((event, session) => {
        if (
          event === "SIGNED_OUT" ||
          (identity.current !== undefined && session?.user.id !== identity.current)
        ) {
          lifecycle.generation++;
          controller.invalidate();
        }
      }).data.subscription;
    } catch {
      /* Load reports actual unavailable configuration. */
    }
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    void controller.load(dateInZone(new Date(), zone), zone);
    return () => {
      lifecycle.generation++;
      subscription?.unsubscribe();
      controller.dispose();
    };
  }, [controller, lifecycle, userId]);
  return <NutritionView owner={owner} state={state} controller={controller} />;
}
