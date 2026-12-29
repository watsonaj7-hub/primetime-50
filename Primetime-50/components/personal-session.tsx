"use client";
import { sampleTarget, draftExample } from "@/lib/draft-examples";
import type { Slot } from "@/lib/weekly-plan";
import type { comparison } from "@/lib/session";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { TrainingClock } from "@/components/training-clock";
import { Recovery } from "@/components/recovery";
import { storeSession } from "@/app/session/actions";
import moves from "@/lib/movements.json";
import { createClient } from "@/lib/supabase/browser";
import { type Entry, type Session } from "@/lib/session";

const list = moves.slice().sort((a, b) => a.name.localeCompare(b.name));
const field =
  "mt-1 block w-full min-w-0 rounded-lg border bg-background p-3 text-base";
const blank = { count: "", targetReps: "", targetKg: "" };
export function PersonalSession({
  owner,
  history,
  plan,
  previous,
  onBack,
}: {
  owner?: string;
  plan?: { day: string; slots: Slot[] };
  previous?: ReturnType<typeof comparison>["previous"];
  onBack?: () => void;
  history: { name: string; reps: number; kg: number }[] | null;
}) {
  const items =
    plan?.slots.map((slot) => ({
      ...sampleTarget(slot),
      name: slot.move.name,
      example: draftExample(slot),
    })) ?? [];
  const [name, choose] = useState(items[0]?.name ?? "");
  const current = items.find((item) => item.name === name);
  const [rounds, setRounds] = useState<Record<string, number>>({});
  const timedRows = Object.entries(rounds).filter(([, n]) => n > 0);
  const timedCount = timedRows.reduce((total, [, n]) => total + n, 0);
  const [goals, setGoals] = useState<Record<string, typeof blank>>(() =>
    Object.fromEntries(
      items.map((item) => [
        item.name,
        {
          count: String(item.count),
          targetReps: String(item.reps),
          targetKg: "",
        },
      ]),
    ),
  );
  const goal = goals[name] ?? blank;
  const [sets, setSets] = useState<Entry[]>([]);
  const [rests, setRests] = useState<Record<string, string>>({});
  const rest =
    rests[plan ? name : ""] ??
    (current && current.count > 1 ? String(current.rest) : "");
  function selectMove(value: string) {
    choose(value);
    setTimer(null);
  }
  function countFor(value: string) {
    return (
      rounds[value] ?? sets.filter((s) => s.exercise_name === value).length
    );
  }
  function targetFor(value: string) {
    const n = Number(goals[value]?.count);
    return Number.isInteger(n) && n >= 1 && n <= 20 ? n : 1;
  }
  const [timer, setTimer] = useState<{ id: string; seconds: number } | null>(
    null,
  );
  const [finished, finish] = useState<Session | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "retry">(
    "idle",
  );
  const [changed, setChanged] = useState(false);
  const [started, setStarted] = useState(() => (plan ? Date.now() : 0));
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!owner) return;
    const { data } = createClient().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || session?.user.id !== owner)
        setChanged(true);
    });
    return () => data.subscription.unsubscribe();
  }, [owner]);
  useEffect(() => {
    if (!started || finished || changed) return;
    const id = setInterval(
      () => setElapsed(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(id);
  }, [started, finished, changed]);
  useEffect(() => {
    if (
      (!sets.length && !timedCount) ||
      (status === "saved" && !timedCount) ||
      changed
    )
      return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sets, timedCount, status, changed]);
  if (changed)
    return (
      <p role="alert">Your account changed. Reload to start a new session.</p>
    );
  const matches = history?.filter((row) => row.name === name);
  const prior = sets.filter((s) => s.exercise_name === name);
  const last = previous?.[name];
  const nextPrevious = last?.find((s) => s.number === prior.length + 1);
  const completeCount = items.filter(
    (item) => countFor(item.name) >= targetFor(item.name),
  ).length;
  const next = items.find(
    (item) => item.name !== name && countFor(item.name) < targetFor(item.name),
  );
  const volume = sets.reduce((n, s) => n + (s.reps ?? 0) * (s.weight ?? 0), 0);
  function log(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!started || !name || prior.length >= 20 || sets.length >= 100) return;
    const form = event.currentTarget,
      data = new FormData(form);
    const row = {
      id: crypto.randomUUID(),
      exercise_key: prior[0]?.exercise_key ?? crypto.randomUUID(),
      exercise_name: name,
      set_number: prior.length + 1,
      reps: Number(data.get("reps")),
      weight: Number(data.get("kg")),
      rpe: Number(data.get("rpe")),
    };
    setSets([...sets, row]);
    setTimer(Number(rest) > 0 ? { id: row.id, seconds: Number(rest) } : null);
    form.reset();
  }
  async function complete() {
    if (
      (!sets.length && !timedCount) ||
      status === "saving" ||
      status === "saved"
    )
      return;
    const record = finished ?? {
      id: crypto.randomUUID(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      sets,
    };
    if (!finished) setElapsed(Math.floor((Date.now() - started) / 1000));
    finish(record);
    setTimer(null);
    if (!owner || !sets.length) return;
    setStatus("saving");
    try {
      setStatus((await storeSession(owner, record)) ? "saved" : "retry");
    } catch {
      setStatus("retry");
    }
  }
  const summary = [
    "PrimeFit personal session",
    new Date(started).toLocaleString(),
    elapsed + " seconds elapsed",
    ...(plan ? [plan.day + " · Personal log"] : []),
    ...timedRows.map(
      ([movement, n]) =>
        movement +
        " · " +
        n +
        (n === 1 ? " timed round completed" : " timed rounds completed"),
    ),
    ...sets.map(
      (s) =>
        s.exercise_name +
        " #" +
        s.set_number +
        " · " +
        s.reps +
        " reps · " +
        s.weight +
        " kg · RPE " +
        s.rpe,
    ),
  ].join("\n");
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {onBack && (
        <Button
          variant="outline"
          disabled={status === "saving"}
          onClick={() => {
            if (
              ((sets.length && status !== "saved") || timedCount) &&
              !window.confirm(
                "Leave this session? Any unsaved sets and timed rounds will be lost.",
              )
            )
              return;
            onBack();
          }}
        >
          Back to my week
        </Button>
      )}
      <section className="rounded-2xl bg-primary p-5 text-primary-foreground">
        <h1 className="text-3xl font-bold">
          {finished
            ? "Session summary"
            : plan
              ? plan.day + " workout"
              : "Personal workout"}
        </h1>
        <p className="my-2">
          {owner ? (
            "Sets save to history when you finish. The record uses the time of submission."
          ) : (
            <>
              Guest session · Download before leaving or{" "}
              <Link className="underline" href="/login?next=/session">
                sign in before starting
              </Link>{" "}
              to save sets.
            </>
          )}
        </p>
        <div className="grid grid-cols-3 gap-2 border-t border-black/30 pt-3 text-sm">
          {[
            [
              "Elapsed",
              Math.floor(elapsed / 60) +
                ":" +
                String(elapsed % 60).padStart(2, "0"),
            ],
            ["Sets", sets.length],
            ["kg × reps", Number(volume.toFixed(2))],
          ].map(([label, n]) => (
            <div key={label}>
              {label}
              <strong className="block break-words text-2xl tabular-nums">
                {n}
              </strong>
            </div>
          ))}
        </div>
      </section>
      {plan && !finished && (
        <section className="rounded-xl border bg-card p-4 space-y-2">
          <h2 className="font-bold">
            {completeCount} of {items.length} exercises complete
          </h2>
          <p className="text-sm">
            Sample targets for review only. Log only what you actually do. Timed
            rounds are included in downloaded notes only.
          </p>
          {items.map((item) => {
            const n = countFor(item.name),
              total = targetFor(item.name);
            return (
              <button
                type="button"
                key={item.name}
                aria-pressed={name === item.name}
                className="flex w-full items-center justify-between gap-2 rounded-lg border p-3 text-left aria-pressed:border-primary aria-pressed:bg-muted"
                onClick={() => selectMove(item.name)}
              >
                <span>{item.name}</span>
                <strong className="shrink-0">
                  {n >= total ? "✓ " : ""}
                  {n}/{total}
                </strong>
              </button>
            );
          })}
        </section>
      )}
      {!finished && (
        <section className="rounded-xl border bg-card p-4">
          {current ? (
            <>
              <h2 className="font-bold text-xl">{name}</h2>
              <p className="my-2 text-sm">Example · {current.example}</p>
              <div className="flex flex-wrap gap-2 mb-3">
                {Array.from({ length: targetFor(name) }, (_, i) => (
                  <span
                    key={i}
                    className={
                      "rounded-md px-2 py-1 text-sm " +
                      (i < countFor(name)
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted")
                    }
                  >
                    {i < countFor(name) ? "✓ " : ""}
                    {current.work ? "Round " : "Set "}
                    {i + 1}
                  </span>
                ))}
              </div>
              {current.work > 0 && (
                <>
                  <TrainingClock
                    key={name}
                    initial={[current.work, current.rest, current.count]}
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      disabled={countFor(name) >= current.count}
                      onClick={() =>
                        setRounds({ ...rounds, [name]: countFor(name) + 1 })
                      }
                    >
                      Mark round complete
                    </Button>
                    <Button
                      variant="outline"
                      disabled={!countFor(name)}
                      onClick={() =>
                        setRounds({ ...rounds, [name]: countFor(name) - 1 })
                      }
                    >
                      Undo round
                    </Button>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <p className="mb-4 text-sm">
                Record your own rep-based training. Targets are yours and stay
                on this page. Timed intervals belong in the{" "}
                <Link className="underline" href="/library">
                  library timer
                </Link>
                .
              </p>
              <label className="font-semibold">
                Exercise
                <select
                  className={field}
                  value={name}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">Choose a movement</option>
                  {list.map((m) => (
                    <option key={m.id}>{m.name}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          {name && !current?.work && (
            <form key={name} onSubmit={log} className="mt-4 space-y-4">
              {current && owner && matches && (
                <div className="rounded-lg bg-secondary p-3 text-sm">
                  <strong>Last personal session · {name}</strong>
                  {last ? (
                    last.map((row) => (
                      <p key={row.number}>
                        Set {row.number} · {row.reps} reps × {row.kg} kg · RPE{" "}
                        {row.effort}
                      </p>
                    ))
                  ) : (
                    <p>No matching sets in recent history.</p>
                  )}
                </div>
              )}
              {owner && !matches && <p>Previous loads could not be checked.</p>}
              {!!matches?.length && (
                <div className="rounded-lg bg-secondary p-3 text-sm">
                  <h2 className="font-bold">Previous bests · {name}</h2>
                  <p>
                    From the latest 100 completed sessions, matched by name and
                    reps. You can copy a result into your editable targets.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {matches.map((m) => (
                      <Button
                        key={m.reps}
                        variant="outline"
                        type="button"
                        onClick={() =>
                          setGoals({
                            ...goals,
                            [name]: {
                              ...goal,
                              targetReps: current?.side
                                ? goal.targetReps
                                : String(m.reps),
                              targetKg: String(m.kg),
                            },
                          })
                        }
                      >
                        Use {m.kg} kg{" "}
                        {current?.side ? "(load only)" : "× " + m.reps}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
              <details>
                <summary className="cursor-pointer font-semibold text-primary">
                  My targets (optional)
                </summary>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(["count", "targetReps", "targetKg"] as const).map(
                    (k, i) => (
                      <label key={k} className="text-sm">
                        {["Sets", "Reps", "Load (kg)"][i]}
                        <input
                          type="number"
                          className={field}
                          min={i === 2 ? 0 : 1}
                          step={i === 2 ? 0.01 : 1}
                          max={[20, 100, 10000][i]}
                          value={goal[k]}
                          onChange={(e) =>
                            setGoals({
                              ...goals,
                              [name]: { ...goal, [k]: e.target.value },
                            })
                          }
                        />
                      </label>
                    ),
                  )}
                </div>
              </details>
              <label className="block text-sm">
                Automatic rest (seconds, optional)
                <input
                  className={field}
                  min={0}
                  max={3600}
                  type="number"
                  value={rest}
                  onChange={(e) =>
                    setRests({ ...rests, [plan ? name : ""]: e.target.value })
                  }
                />
              </label>
              {timer && (
                <div className="rounded-xl bg-secondary p-3">
                  <TrainingClock
                    key={timer.id}
                    autoStart
                    restSeconds={timer.seconds}
                  />
                </div>
              )}
              {prior.length < 20 && sets.length < 100 ? (
                <>
                  <h2 className="text-xl font-bold">
                    {current && prior.length >= targetFor(name)
                      ? "Target reached · Extra set " + (prior.length + 1)
                      : "Set " + (prior.length + 1)}
                    {goal.count ? " · Target " + goal.count + " sets" : ""}
                  </h2>
                  {(goal.targetKg || goal.targetReps) && (
                    <p>
                      Target · {goal.targetReps || "—"} reps
                      {current?.side ? " per side" : ""} ·{" "}
                      {goal.targetKg || "—"} kg
                    </p>
                  )}
                  {nextPrevious && (
                    <p>
                      Last time at this set · {nextPrevious.reps} reps ×{" "}
                      {nextPrevious.kg} kg
                    </p>
                  )}
                  {current?.side && (
                    <p>
                      Target reps are per side. Enter total reps across both
                      sides in the log.
                    </p>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    {["reps", "kg", "rpe"].map((key, i) => (
                      <label key={key} className="text-sm font-semibold">
                        {["Reps", "Load (kg)", "RPE"][i]}
                        <input
                          name={key}
                          className={field}
                          required
                          type="number"
                          inputMode={i === 0 ? "numeric" : "decimal"}
                          min={i === 2 ? 1 : 0}
                          max={[100, 10000, 10][i]}
                          step={[1, 0.01, 0.1][i]}
                        />
                      </label>
                    ))}
                  </div>
                  <p className="text-sm">
                    Enter actual values. Use 0 kg for no external load. Rate
                    effort from 1 to 10.
                  </p>
                  {started ? (
                    <Button type="submit" className="w-full">
                      Log set
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      className="w-full"
                      onClick={() => setStarted(Date.now())}
                    >
                      Start session
                    </Button>
                  )}
                </>
              ) : (
                <p>
                  Set limit reached. Up to 20 per exercise and 100 per session.
                </p>
              )}
            </form>
          )}
          {current && next && (
            <Button
              className="mt-3 w-full"
              variant="secondary"
              onClick={() => selectMove(next.name)}
            >
              Next exercise · {next.name}
            </Button>
          )}
        </section>
      )}
      {!!(sets.length || timedCount) && (
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="text-xl font-bold">Recorded sets</h2>
          {timedRows.map(([movement, n]) => (
            <p key={movement}>
              {movement} · {n} timed {n === 1 ? "round" : "rounds"} completed
              (download only)
            </p>
          ))}
          <ol className="divide-y">
            {sets.map((s) => (
              <li key={s.id} className="py-2">
                <strong>
                  {s.exercise_name} · Set {s.set_number}
                </strong>
                <p>
                  {s.reps} reps · {s.weight} kg · RPE {s.rpe}
                </p>
                {previous?.[s.exercise_name]
                  ?.filter((row) => row.number === s.set_number)
                  .map((row) => (
                    <p key={row.number} className="text-sm">
                      Last session · {row.reps} reps × {row.kg} kg · Change{" "}
                      {Number(((s.weight ?? 0) - (row.kg ?? 0)).toFixed(2))} kg,{" "}
                      {(s.reps ?? 0) - (row.reps ?? 0)} reps
                    </p>
                  ))}
                {history
                  ?.filter(
                    (b) => b.name === s.exercise_name && b.reps === s.reps,
                  )
                  .map((b) => (
                    <p key={b.reps} className="text-sm text-primary">
                      Compared with prior best at these reps ·{" "}
                      {Number(((s.weight ?? 0) - b.kg).toFixed(2))} kg
                    </p>
                  ))}
              </li>
            ))}
          </ol>
          {!finished && (
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={!sets.length}
                variant="outline"
                onClick={() => {
                  if (plan) selectMove(sets[sets.length - 1].exercise_name);
                  setSets(sets.slice(0, -1));
                  setTimer(null);
                }}
              >
                Undo last set
              </Button>
              <Button onClick={complete}>Finish session</Button>
            </div>
          )}
          <p role="status">
            {!sets.length
              ? "Timed rounds are download only."
              : status === "saving"
                ? "Saving…"
                : status === "saved"
                  ? "Saved to workout history."
                  : status === "retry"
                    ? "Save not confirmed. Keep this page open and retry."
                    : finished
                      ? "Guest record only. Download to keep a copy."
                      : "Unsaved until you finish."}
          </p>
          {status === "retry" && <Button onClick={complete}>Retry save</Button>}
          {status === "saved" && (
            <Link className="underline" href={"/progress?id=" + finished?.id}>
              Open saved session
            </Link>
          )}
        </section>
      )}
      {finished && <Recovery summary={summary} />}
    </div>
  );
}
