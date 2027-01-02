"use client";
import { ExerciseSearch } from "@/components/exercise-search";
import { draftExample } from "@/lib/draft-examples";
import { PlannedSession } from "@/components/planned-session";
import { saveWeek } from "@/app/builder/week";
import { packWeek, type SavedWeek } from "@/lib/saved-week";
import { prepareLog } from "@/app/builder/actions";
import type { comparison } from "@/lib/session";
import Link from "next/link";
import { matchingNames } from "@/lib/movement-match";
import { useRef, useState } from "react";
import {
  Dumbbell,
  Footprints,
  Timer,
  Layers,
  Download,
  Check,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrainingClock } from "@/components/training-clock";
import {
  buildWeek,
  eligible,
  modes,
  options,
  requirements,
  type Mode,
  type Focus,
  type Level,
  focuses,
  weekdays,
  spacedDays,
} from "@/lib/weekly-plan";

import type { PlanDefaults } from "@/lib/plan-preferences";
import { answers, dayKey } from "@/lib/dashboard";

const icons = [Dumbbell, Footprints, Timer, Layers];
const descriptions = [
  "Traditional lifts",
  "Everyday movement",
  "Interval training",
  "All three styles",
];
const colours = {
  Strength: "bg-lime-100 text-lime-900",
  Functional: "bg-sky-100 text-sky-900",
  HIIT: "bg-orange-100 text-orange-900",
};
const disclaimer =
  "Planning draft only. Time blocks include setup and breaks. They are not continuous work targets. This draft does not screen for health conditions or approve exercises.";
const input =
  "mt-1 w-full rounded-lg border bg-card px-3 py-3 text-base font-normal";

export function WeeklyBuilder({
  showExamples,
  defaults,
  recent,
  owner,
}: {
  showExamples: boolean;
  defaults: PlanDefaults | null;
  recent: string[] | null;
  owner?: string;
}) {
  const [mode, setMode] = useState<Mode>(defaults?.mode ?? "Hybrid");
  const [focus, setFocus] = useState<Focus>(defaults?.focus ?? "Balanced");
  const [level, setLevel] = useState<Level>(defaults?.level ?? "beginner");
  const [schedule, setSchedule] = useState(() =>
    spacedDays(defaults?.days ?? 3),
  );
  const [omitRecent, setOmitRecent] = useState(false);
  const [excludeQuery, setExcludeQuery] = useState("");
  const [excluded, setExcluded] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [checkIn, setCheckIn] = useState("");
  const request = useRef(0);
  const [minutes, setMinutes] = useState(String(defaults?.minutes ?? 30));
  const [days, setDays] = useState(defaults?.days ?? 3);
  const [gear, setGear] = useState(defaults?.gear ?? ["Bodyweight"]);
  const [week, setWeek] = useState<ReturnType<typeof buildWeek>>([]);
  const [saved,setSaved]=useState<SavedWeek>();
  async function swap(next:ReturnType<typeof buildWeek>){
    if(!owner){setWeek(next);return;}
    if(!saved||busy)return;
    const ticket=++request.current;
    setBusy(true);
    setStartError("");
    try {
      const result=await saveWeek(owner,packWeek(next),saved.id);
      if(ticket!==request.current)return;
      setSaved({...result,sessions:next});
      setWeek(next);
    }catch{
      if(ticket===request.current)setStartError("Swap not confirmed. Check your saved week in Train.");
    }finally{if(ticket===request.current)setBusy(false);}
  }
  const [active, setActive] = useState<{
    index: number;
    history: ReturnType<typeof comparison> | null;
  } | null>(null);
  const [startError, setStartError] = useState("");
  async function begin(index: number) {
    const ticket = ++request.current;
    setBusy(true);
    setStartError("");
    try {
      const result = owner
        ? await prepareLog(owner, dayKey(new Date()), saved?.id,week[index].day)
        : { history: null, error: undefined };
      if (ticket !== request.current) return;
      if (result.error) {
        setStartError(result.error);
        return;
      }
      setActive({ index, history: result.history });
      window.scrollTo(0, 0);
    } catch {
      if (ticket === request.current)
        setStartError(
          "Couldn’t verify your account or check-in. Refresh and try again.",
        );
    } finally {
      if (ticket === request.current) setBusy(false);
    }
  }
  const [error, setError] = useState("");
  const [variant, setVariant] = useState(0);
  const output = useRef<HTMLHeadingElement>(null);
  const exclude = omitRecent && recent ? [...excluded, ...recent] : excluded;
  const pool = eligible(gear, level, exclude);
  const available = eligible(gear, level);
  const candidates = excludeQuery.trim() ? matchingNames(available, excludeQuery) :
    available.filter(move => excluded.includes(move.id));
  const totals = week
    .flatMap((s) => s.slots)
    .reduce(
      (sum, slot) => {
        sum[slot.style] += slot.minutes;
        return sum;
      },
      { Strength: 0, Functional: 0, HIIT: 0 },
    );
  function invalidate() {
    request.current++;
    setBusy(false);
    setStartError("");
    setCheckIn("");
    setWeek([]);
    setSaved(undefined);
    setError("");
    setVariant(0);
  }
  async function generate() {
    const ticket = ++request.current;
    setBusy(true);
    setError("");
    setStartError("");
    setCheckIn("");
    try {
      const next = buildWeek(
        {
          mode,
          days,
          minutes: Number(minutes),
          gear,
          schedule,
          focus,
          level,
          exclude,
        },
        variant,
      );
      if (owner) {
        const query = new URLSearchParams({ owner, day: dayKey(new Date()) });
        const response = await fetch("/api/readiness?" + query, {
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok)
          throw Error(
            "We couldn’t check today’s entry. Refresh and try again.",
          );
        const { entry } = await response.json();
        const parsed = entry === null ? null : answers.safeParse(entry);
        if (ticket !== request.current) return;
        if (parsed && !parsed.success)
          throw Error("Today’s check-in is unavailable.");
        if (parsed?.data.discomfort)
          throw Error(
            "You recorded discomfort today. The builder cannot assess it, so this draft is paused. Review your check-in on Home.",
          );
        setCheckIn(
          parsed
            ? "Today’s check-in · Sleep " +
                parsed.data.sleep.toLowerCase() +
                " · Energy " +
                parsed.data.energy.toLowerCase() +
                " · Soreness " +
                parsed.data.soreness.toLowerCase() +
                ". Adjust your draft as needed."
            : "No check-in today. You can add one on Home.",
        );
        const result=await saveWeek(owner,packWeek(next)).catch(()=>null);
        if(ticket!==request.current)return;
        if(!result)throw Error("Week could not be saved. Check Train or try again.");
        setSaved({...result,sessions:next});
      }
      setWeek(next);
      setVariant(variant + 1);
      setError("");
      requestAnimationFrame(() => output.current?.focus());
    } catch (e) {
      if (ticket !== request.current) return;
      setError(
        e instanceof TypeError
          ? "Connection failed. Please retry."
          : e instanceof Error
            ? e.message
            : "Please check your choices.",
      );
      setWeek([]);
    } finally {
      if (ticket === request.current) setBusy(false);
    }
  }
  function download() {
    const lines = [
      "PrimeFit 50+ | " + mode + " weekly draft",
      days + " days x " + minutes + " min",
      "Library level: up to " + level,
      ...(mode === "Hybrid" ? ["Time split: " + focus] : []),
      disclaimer,
      ...(showExamples
        ? [
            "Sample targets for review only. These examples are not personalised exercise advice.",
          ]
        : []),
      "Equipment: " + gear.join(", "),
    ];
    for (const session of week) {
      lines.push("", session.day);
      for (const slot of session.slots)
        lines.push(
          slot.minutes +
            " min | " +
            slot.style +
            " | " +
            slot.move.name +
            " | " +
            requirements(slot.move).join(" + ") +
            (showExamples ? " | Example: " + draftExample(slot) : ""),
        );
    }
    const url = URL.createObjectURL(
      new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "PrimeFit-" + mode + "-week.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  if (active)
    return (
      <PlannedSession
        owner={owner}
        history={active.history?.best ?? null}
        previous={active.history?.previous}
        plan={week[active.index]}
        savedWeek={saved}
        onCompleted={setSaved}
        onBack={() => {
          setActive(null);
          requestAnimationFrame(() =>
            document.getElementById("start-" + active.index)?.focus(),
          );
        }}
      />
    );
  const today = week.findIndex(
    (s) => s.day === weekdays[(new Date().getDay() + 6) % 7],
  );
  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-primary p-5 text-primary-foreground sm:p-7">
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest">
          PrimeFit 50+ · Weekly planner
        </p>
        <h1 className="text-3xl font-bold sm:text-4xl">Workout builder</h1>
        <p className="mt-2 max-w-2xl">
          {defaults
            ? "Starting from your profile · " +
              defaults.goal +
              " · " +
              defaults.experience +
              " · " +
              defaults.location
            : "Choose your training days, equipment and focus. Personalise each session before downloading your week."}
        </p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <form
          className="min-w-0 space-y-5 rounded-xl border bg-card p-4 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            void generate();
          }}
        >
          <fieldset>
            <legend className="mb-3 text-xl font-bold">Training style</legend>
            <div className="grid grid-cols-2 gap-2">
              {modes.map((name, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={mode === name}
                    aria-label={name}
                    onClick={() => {
                      if (name !== mode) {
                        invalidate();
                        setMode(name);
                      }
                    }}
                    className={
                      "rounded-xl border-2 p-3 text-left " +
                      (mode === name
                        ? "border-primary bg-secondary text-primary"
                        : "border-transparent bg-background")
                    }
                  >
                    <span className="flex items-center justify-between">
                      <Icon size={22} />
                      {mode === name && <Check size={18} />}
                    </span>
                    <span className="mt-2 block font-bold">{name}</span>
                    <span className="block text-sm">{descriptions[i]}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          {mode === "Hybrid" && (
            <label className="block text-sm font-semibold">
              Hybrid focus
              <select
                className={input}
                value={focus}
                onChange={(e) => {
                  invalidate();
                  setFocus(e.target.value as Focus);
                }}
              >
                {focuses.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <span className="mt-2 block text-sm font-normal text-muted-foreground">
                {focus === "Balanced"
                  ? "Split time across all three styles."
                  : "Allow more planning time for " +
                    focus +
                    " while keeping all three styles."}
              </span>
            </label>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold">
              Minutes per session
              <input
                type="number"
                min="10"
                max="120"
                required
                value={minutes}
                className={input}
                onChange={(e) => {
                  invalidate();
                  setMinutes(e.target.value);
                }}
              />
            </label>
            <label className="text-sm font-semibold">
              Days per week
              <select
                value={days}
                className={input}
                onChange={(e) => {
                  invalidate();
                  setDays(Number(e.target.value));
                  setSchedule(spacedDays(Number(e.target.value)));
                }}
              >
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <fieldset>
            <legend className="mb-2 font-semibold">
              Training days · {schedule.length} of {days} selected
            </legend>
            <div className="flex flex-wrap gap-1">
              {weekdays.map((d) => (
                <button
                  type="button"
                  key={d}
                  aria-label={d}
                  aria-pressed={schedule.includes(d)}
                  className="min-h-11 min-w-11 flex-1 rounded-lg border px-1 text-sm font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                  onClick={() => {
                    invalidate();
                    setSchedule(
                      schedule.includes(d)
                        ? schedule.filter((x) => x !== d)
                        : [...schedule, d],
                    );
                  }}
                >
                  {d.slice(0, 3)}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="mt-2 min-h-9 text-sm underline"
              onClick={() => {
                invalidate();
                setSchedule(spacedDays(days));
              }}
            >
              Space days evenly
            </button>
          </fieldset>
          <label className="block text-sm font-semibold">
            Library difficulty
            <select
              value={level}
              className={input}
              onChange={(e) => {
                invalidate();
                setLevel(e.target.value as Level);
              }}
            >
              <option value="beginner">Beginner only</option>
              <option value="intermediate">Up to intermediate</option>
              <option value="expert">All levels, including expert</option>
            </select>
          </label>
          <p className="text-sm text-muted-foreground">
            {defaults ? (
              <>
                Your schedule and equipment come from your profile. Experience
                sets the starting difficulty, and your goal sets the Hybrid
                focus. Edits apply only to this draft.
                {defaults.mode !== "Hybrid" &&
                  " Your starting equipment and level don’t cover three distinct Hybrid movements, so we selected " +
                    defaults.mode +
                    " where possible."}
              </>
            ) : (
              <>
                Using editable examples.{" "}
                <Link
                  href="/login?next=/builder"
                  className="font-semibold underline"
                >
                  Sign in
                </Link>{" "}
                with a completed profile to use saved preferences.
              </>
            )}
          </p>
          <fieldset>
            <legend className="text-xl font-bold">Available equipment</legend>
            <p className="mb-2 text-sm">
              Select everything available, including bodyweight. Check
              individual machine and space requirements.
            </p>
            <div className="flex flex-wrap gap-2">
              {options.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={gear.includes(item)}
                  onClick={() => {
                    invalidate();
                    setGear(
                      gear.includes(item)
                        ? gear.filter((g) => g !== item)
                        : [...gear, item],
                    );
                  }}
                  className={
                    "inline-flex min-h-11 items-center gap-1 rounded-full border px-3 text-sm font-semibold " +
                    (gear.includes(item)
                      ? "bg-primary text-primary-foreground"
                      : "bg-card")
                  }
                >
                  {gear.includes(item) && <Check size={15} />}
                  {item}
                </button>
              ))}
            </div>
          </fieldset>
          <details className="rounded-xl border p-3">
            <summary className="cursor-pointer font-semibold">
              Movement preferences · {excluded.length} excluded
            </summary>
            {owner && (
              <label className="my-3 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={omitRecent}
                  disabled={!recent?.length}
                  onChange={(e) => {
                    invalidate();
                    setOmitRecent(e.target.checked);
                  }}
                />
                {recent === null
                  ? "Workout history unavailable"
                  : recent.length
                    ? "Skip movements from my last three completed workouts (" +
                      recent.length +
                      ")"
                    : "No recent matches in your history"}
              </label>
            )}
            <p className="my-2 text-sm">
              Search and tick movements to leave out of the draft and swap results.
            </p>
            <button
              type="button"
              onClick={() => {
                invalidate();
                setExcluded([]);
                setOmitRecent(false);
              }}
              className="mb-2 text-sm underline"
            >
              Clear exclusions
            </button>
            <input type="search" aria-label="Search exercises to exclude" className={input}
              placeholder="Search exercises to exclude" value={excludeQuery}
              onChange={e => setExcludeQuery(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}/>
            {!!excludeQuery.trim() && !candidates.length && <p role="status">No matching exercises.</p>}
            <div key={excludeQuery} className="max-h-56 overflow-auto">
              {candidates.map((m) => (
                <label
                  key={m.id}
                  className="flex min-h-11 items-center gap-3 text-sm"
                >
                  <input
                    type="checkbox"
                    className="size-5 shrink-0"
                    checked={excluded.includes(m.id)}
                    onChange={(e) => {
                      invalidate();
                      setExcluded(
                        e.target.checked
                          ? [...excluded, m.id]
                          : excluded.filter((id) => id !== m.id),
                      );
                    }}
                  />
                  {m.name}
                </label>
              ))}
            </div>
          </details>
          <p role="status" className="text-sm">
            {pool.length} movement matches across all styles ·{" "}
            <Link href="/library" className="underline">
              Exercise library
            </Link>
          </p>
          {error && (
            <p role="alert" className="font-semibold text-destructive">
              {error}
            </p>
          )}
          {owner && <p className="text-sm">Building or remixing replaces your active week in Train. Your workout history stays saved.</p>}
          <Button type="submit" disabled={busy} className="w-full" size="lg">
            {busy
              ? "Building…"
              : week.length
                ? "Generate another draft"
                : "Build my week"}
          </Button>
        </form>
        <section aria-label="Weekly draft" className="min-w-0 space-y-4">
          <div className="rounded-xl border bg-card p-5">
            <h2
              ref={output}
              tabIndex={-1}
              className="scroll-mt-40 text-2xl font-bold"
            >
              {mode} · {days} {days === 1 ? "day" : "days"}
            </h2>
            <p className="mt-1 font-semibold text-primary">
              {minutes} min per session · {days * Number(minutes)} min per week
            </p>
            <p className="mt-3 text-sm">
              {showExamples
                ? "Sample targets for review only. They are not personalised exercise advice. Blocks include setup and rest."
                : disclaimer}
            </p>
            <div className="mt-4 rounded-lg border p-3">
              <Button asChild>
                <a href="/session" target="_blank" rel="noopener noreferrer">
                  Open workout log ↗
                </a>
              </Button>
              <p className="mt-2 text-sm">
                {showExamples && week.length ? (
                  "Start a day below to load its exercises and sample targets here. Open workout log is for manual entry. Sign in before starting to save rep-based sets. Timed rounds are download only."
                ) : (
                  <>
                    Your plan stays open in this tab. In the new tab, select
                    each exercise and log your actual reps, weight and effort.
                    Sign in before starting to save sets to Progress when you
                    finish. Timed intervals are not saved as sets.
                  </>
                )}
              </p>
            </div>
            {week.length > 0 ? (
              <>
                <div
                  className="my-4 flex h-3 overflow-hidden rounded-full"
                  aria-hidden
                >
                  {Object.entries(totals).map(([name, n]) => (
                    <span
                      key={name}
                      className={
                        name === "Strength"
                          ? "bg-lime-400"
                          : name === "Functional"
                            ? "bg-sky-400"
                            : "bg-orange-400"
                      }
                      style={{
                        width: (100 * n) / (days * Number(minutes)) + "%",
                      }}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(totals)
                    .filter(([, n]) => n > 0)
                    .map(([name, n]) => (
                      <span
                        key={name}
                        className={
                          "rounded-lg px-2 py-1 text-sm font-bold " +
                          colours[name as keyof typeof colours]
                        }
                      >
                        {name} · {n} min
                      </span>
                    ))}
                </div>
                {checkIn && (
                  <p className="mt-3 rounded-lg bg-secondary p-3 text-sm">
                    {checkIn}{" "}
                    <Link className="underline" href="/">
                      Home
                    </Link>
                  </p>
                )}
                <p className="my-3 text-sm">
                  {owner ? <>Saved to your account · <Link className="underline" href="/workout">View my week in Train</Link></> : "Download before leaving. Changing your preferences clears this draft."}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={busy} onClick={download}>
                    <Download size={18} />
                    Download draft
                  </Button>
                  <Button variant="outline" disabled={busy} onClick={generate}>
                    <RefreshCw size={16} />
                    Remix
                  </Button>
                </div>
              </>
            ) : (
              <p className="mt-4 rounded-lg bg-secondary p-3 text-sm">
                Select Build my week to see the sessions here.{" "}
                {mode === "Hybrid" &&
                  "Each day includes strength, functional training and HIIT."}
              </p>
            )}
          </div>
          {week.map(({ day, slots }, di) => (
            <div key={day} className="rounded-xl border bg-card p-4">
              <h3 className="flex justify-between text-lg font-bold">
                {day}
                <span>{minutes} min</span>
              </h3>
              {showExamples && (
                <>
                  <Button
                    id={"start-" + di}
                    className="mt-3 w-full"
                    disabled={busy || saved?.completed.includes(day)}
                    onClick={() => begin(di)}
                  >
                    {saved?.completed.includes(day) ? "✓ Completed" : di === today
                      ? "Start today’s workout"
                      : "Start " + day + "’s workout"}
                  </Button>
                  {startError && <p role="alert">{startError}</p>}
                </>
              )}
              {slots.map((slot, si) => {
                const choices = pool.filter(
                  (m) =>
                    m.styles.includes(slot.style) &&
                    !slots.some((s, j) => j !== si && s.move.id === m.id),
                );
                return (
                  <div key={si} className="mt-3 border-t pt-3">
                    <div className="flex items-center justify-between">
                      <span
                        className={
                          "rounded-md px-2 py-1 text-sm font-semibold " +
                          colours[slot.style]
                        }
                      >
                        {slot.style}
                      </span>
                      <span className="text-sm font-semibold">
                        {slot.minutes} min block
                      </span>
                    </div>
                    <ExerciseSearch key={slot.move.id}
                      label={day + " movement " + (si + 1)}
                      current={slot.move.name}
                      items={choices.filter(m => m.id !== slot.move.id).map(move => ({
                        name:move.name, detail:requirements(move).join(" + "), move
                      }))}
                      disabled={busy || saved?.completed.includes(day) || choices.length < 2}
                      onChoose={({move}) => {
                          void swap(
                            week.map((session, d) =>
                              d !== di
                                ? session
                                : {
                                    ...session,
                                    slots: slots.map((s, i) =>
                                      i === si ? { ...s, move } : s,
                                    ),
                                  },
                            ),
                          );
                      }}
                    />
                    {showExamples && (
                      <p className="mt-2 rounded-lg bg-muted p-3 font-semibold">
                        <span className="block text-sm text-muted-foreground">
                          Example target
                        </span>
                        {draftExample(slot)}
                      </p>
                    )}
                    <p className="mt-1 text-sm text-muted-foreground">
                      {requirements(slot.move).join(" + ")} · {slot.move.level}{" "}
                      ·{" "}
                      {choices.length > 1
                        ? "Search to swap"
                        : "Only available match"}
                    </p>
                  </div>
                );
              })}
            </div>
          ))}
          {!!week.length && (mode === "Hybrid" || mode === "HIIT") && (
            <details className="rounded-xl border bg-card p-4">
              <summary className="mb-3 cursor-pointer font-semibold">
                Interval timer
              </summary>
              <TrainingClock />
            </details>
          )}
          {!week.length && (
            <Button asChild>
              <Link href="/session">Log my own session</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href="/workout">View reviewed workouts</Link>
          </Button>
        </section>
      </div>
    </div>
  );
}
