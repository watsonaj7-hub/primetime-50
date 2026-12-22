"use client";
import Link from "next/link";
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
  type Preferences,
} from "@/lib/weekly-plan";

const icons = [Dumbbell, Footprints, Timer, Layers];
const descriptions = [
  "Traditional lifts",
  "Everyday movement",
  "Interval training",
  "All three styles",
];
const colours = {
  Strength: "bg-teal-100 text-teal-900",
  Functional: "bg-sky-100 text-sky-900",
  HIIT: "bg-orange-100 text-orange-900",
};
const disclaimer =
  "Planning draft only. Time blocks include setup and breaks. They are not continuous work targets. This draft does not screen for health conditions or approve exercises.";
const input =
  "mt-1 w-full rounded-lg border bg-card px-3 py-3 text-base font-normal";

export function WeeklyBuilder({
  defaults,
}: {
  defaults: Omit<Preferences, "mode"> | null;
}) {
  const [mode, setMode] = useState<Mode>("Hybrid");
  const [minutes, setMinutes] = useState(String(defaults?.minutes ?? 30));
  const [days, setDays] = useState(defaults?.days ?? 3);
  const [gear, setGear] = useState(defaults?.gear ?? ["Bodyweight"]);
  const [week, setWeek] = useState<ReturnType<typeof buildWeek>>([]);
  const [error, setError] = useState("");
  const [variant, setVariant] = useState(0);
  const output = useRef<HTMLHeadingElement>(null);
  const pool = eligible(gear);
  function invalidate() {
    setWeek([]);
    setError("");
    setVariant(0);
  }
  function generate() {
    try {
      setWeek(
        buildWeek({ mode, days, minutes: Number(minutes), gear }, variant),
      );
      setVariant(variant + 1);
      setError("");
      requestAnimationFrame(() => output.current?.focus());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please check your choices.");
      setWeek([]);
    }
  }
  function download() {
    const lines = [
      "PrimeFit 50+ | " + mode + " weekly draft",
      days + " days x " + minutes + " min",
      disclaimer,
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
            requirements(slot.move).join(" + "),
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
  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-primary p-5 text-primary-foreground sm:p-7">
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest">
          PrimeFit 50+ · Weekly planner
        </p>
        <h1 className="text-3xl font-bold sm:text-4xl">Workout builder</h1>
        <p className="mt-2 max-w-2xl">
          Choose a training style and the equipment you have. Build a weekly
          draft, swap movements and download your plan.
        </p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <form
          className="min-w-0 space-y-5 rounded-xl border bg-card p-4 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            generate();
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
          <p className="text-sm text-muted-foreground">
            {defaults ? (
              "Started with your saved schedule and matching equipment. Changes here stay in this draft."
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
                    (gear.includes(item) ? "bg-primary text-primary-foreground" : "bg-card")
                  }
                >
                  {gear.includes(item) && <Check size={15} />}
                  {item}
                </button>
              ))}
            </div>
          </fieldset>
          <p role="status" className="text-sm">
            {pool.length} equipment matches across all styles ·{" "}
            <Link href="/library" className="underline">
              Exercise library
            </Link>
          </p>
          {error && (
            <p role="alert" className="font-semibold text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" size="lg">
            {week.length ? "Generate another draft" : "Build my week"}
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
            <p className="mt-3 text-sm">{disclaimer}</p>
            {week.length > 0 ? (
              <>
                <p className="my-3 text-sm">
                  Download before leaving. Changing your preferences clears this
                  draft.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={download}>
                    <Download size={18} />
                    Download draft
                  </Button>
                  <Button variant="outline" onClick={generate}>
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
                    <select
                      className={input}
                      aria-label={day + " movement " + (si + 1)}
                      value={slot.move.id}
                      disabled={choices.length < 2}
                      onChange={(e) => {
                        const move = choices.find(
                          (m) => m.id === e.target.value,
                        );
                        if (move)
                          setWeek(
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
                    >
                      {choices.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {requirements(slot.move).join(" + ")} ·{" "}
                      {choices.length > 1
                        ? "Select to swap"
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
          <Button asChild><Link href="/session">Log my own session</Link></Button>
          <Button asChild variant="outline">
            <Link href="/workout">View reviewed workouts</Link>
          </Button>
        </section>
      </div>
    </div>
  );
}
