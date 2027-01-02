"use client";
import { ManualEntry, ExerciseOrder } from "./manual-workout";
import { useSessionPause } from "./session-pause";
import { personalDraft, isBest, lastSet } from "@/lib/session-draft";
import type { comparison } from "@/lib/session";
import { ExerciseActions, SessionControls } from "./session-controls";
import { extraSets } from "@/lib/exercise-search";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { TrainingClock } from "@/components/training-clock";
import { Recovery, PreviousNote, usePreviousNotes, useExerciseNotes } from "@/components/recovery";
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
  history, previous,
}: {
  owner?: string;
  previous?: ReturnType<typeof comparison>["previous"];
  history: { name: string; reps: number; kg: number }[] | null;
}) {
  const [version, reset] = useState(0);
  return <PersonalWorkout key={version} owner={owner} history={history} previous={previous} onCancel={() => reset(version + 1)} />;
}

function PersonalWorkout({ owner, history, previous, onCancel }: Parameters<typeof PersonalSession>[0] & { onCancel: () => void }) {
  const [added, setAdded] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const notes = usePreviousNotes(owner);
  const exerciseNotes = useExerciseNotes();
  const [name, choose] = useState("");
  const [goals, setGoals] = useState<Record<string, typeof blank>>({});
  const goal = goals[name] ?? blank;
  const [sets, setSets] = useState<Entry[]>([]);
  const [rest, setRest] = useState("");
  const [timer, setTimer] = useState<{ id: string; seconds: number } | null>(
    null,
  );
  const [finished, finish] = useState<Session | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "retry">(
    "idle",
  );
  const [changed, setChanged] = useState(false);
  const [started, setStarted] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const remaining = useRef(0);
  const pause = useSessionPause(owner,"Personal",null,personalDraft,()=>({
    name,added,drafts,goals,rest,sets,notes:exerciseNotes.values,elapsed:Date.now()-started,
    restLeft:timer?remaining.current*1000:0,
  }), draft=>{
    choose(draft.name);setAdded(draft.added);setDrafts(draft.drafts);setGoals(draft.goals);
    setSets(draft.sets);setRest(draft.rest);exerciseNotes.setValues(draft.notes);
    setElapsed(Math.floor(draft.elapsed/1000));setStarted(Date.now()-draft.elapsed);
    setTimer(draft.restLeft?{id:crypto.randomUUID(),seconds:Math.ceil(draft.restLeft/1000)}:null);
  },onCancel);
  useEffect(() => {
    if (!owner) return;
    const { data } = createClient().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || session?.user.id !== owner)
        setChanged(true);
    });
    return () => data.subscription.unsubscribe();
  }, [owner]);
  useEffect(() => {
    if (!started || finished || changed || pause.paused) return;
    const id = setInterval(
      () => setElapsed(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(id);
  }, [started, finished, changed,pause.paused]);
  useEffect(() => {
    if ((!added.length && !sets.length && !exerciseNotes.dirty) || (finished && status!=="retry" && status!=="saving") || (pause.paused && owner) || changed) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [added, sets, exerciseNotes.dirty, finished, changed,pause.paused,owner,status]);
  if (changed)
    return (
      <p role="alert">Your account changed. Reload to start a new session.</p>
    );
  if(pause.panel)return pause.panel;
  const matches = history?.filter((row) => row.name === name);
  const prior = sets.filter((s) => s.exercise_name === name);
  const last=lastSet(previous,name,prior.length+1);
  const names=[...added,...sets.map(s=>s.exercise_name)];
  const reserved=sets.length+added.reduce((n,exercise)=>n+Math.max(0,extraSets-sets.filter(s=>s.exercise_name===exercise).length),0);
  function addExercise(exercise: string) {
    if (reserved + extraSets > 100 || names.includes(exercise)) return;
    setAdded([...added, exercise]);
    setGoals({ ...goals, [exercise]: { ...blank, count: String(extraSets) } });
    if (started || !name) choose(exercise);
  }
  function removeExercise(exercise: string) {
    if ((exerciseNotes.values[exercise]?.trim() || Object.keys(drafts[exercise] ?? {}).length) &&
        !confirm("Remove " + exercise + " and its draft entries?")) return;
    const next = added.filter(item => item !== exercise);
    setAdded(next);
    setDrafts({ ...drafts, [exercise]: {} });
    exerciseNotes.setValues({ ...exerciseNotes.values, [exercise]: "" });
    setGoals({ ...goals, [exercise]: blank });
    if (name === exercise) choose(next[0] ?? "");
  }
  const nextExercise = added.find(item => item !== name &&
    sets.filter(set => set.exercise_name === item).length < Number(goals[item]?.count || extraSets));
  const canLog = prior.length < 20 && (reserved < 100 || (added.includes(name) && prior.length < extraSets));
  const volume = sets.reduce((n, s) => n + (s.reps ?? 0) * (s.weight ?? 0), 0);
  function log(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!started || !name || !canLog) return;
    const form = event.currentTarget,
      data = new FormData(form);
    const row = {
      id: crypto.randomUUID(),
      exercise_key: prior[0]?.exercise_key ?? crypto.randomUUID(),
      exercise_name: name,
      set_number: prior.length + 1,
      reps: Number(data.get("reps")),
      weight: Number(data.get("kg")),
      rpe: null,
    };
    setSets([...sets, row]);
    setTimer(Number(rest) > 0 ? { id: row.id, seconds: Number(rest) } : null);
    setDrafts({ ...drafts, [name]: {} });
  }
  async function complete() {
    if (!sets.length || status === "saving" || status === "saved") return;
    const record = finished ?? {
      id: crypto.randomUUID(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      sets,
    };
    if (!finished) setElapsed(Math.floor((Date.now() - started) / 1000));
    finish(record);
    setTimer(null);
    if (!owner) return;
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
    ...sets.map(
      (s) =>
        s.exercise_name +
        " #" +
        s.set_number +
        " · " +
        s.reps +
        " reps · " +
        s.weight +
        " kg",
    ),
  ].join("\n");
  return (
    <div className="mx-auto max-w-3xl space-y-4" inert={pause.busy}>
      <section className="rounded-2xl bg-primary p-5 text-primary-foreground">
        <h1 className="text-3xl font-bold">
          {finished ? "Session summary" : started ? "Personal workout" : "Build my own workout"}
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
      {!finished && (
        <section className="rounded-xl border bg-card p-4">
          <p className="mb-4 text-sm">
            {started ? "Add another exercise or select one below to log a set." :
              "Add exercises by name or pick from the library. Arrange them in order, then start your session. Each exercise starts with a target of 3 sets."}
          </p>
          {!!started && <div className="mb-3">{pause.button(false)}</div>}
          <ManualEntry names={names} previous={Object.keys(previous ?? {})}
            full={reserved + extraSets > 100} add={addExercise} />
          <SessionControls libraryOnly names={names} count={reserved}
            onCancel={onCancel} onAdd={move => addExercise(move.name)} />
          {!started && added.length > 0 && <>
            <ExerciseOrder items={added} reorder={items => { setAdded(items); choose(items[0]); }}
              remove={removeExercise} />
            <Button type="button" className="mb-4 w-full" onClick={() => {
              choose(added[0]);
              setStarted(Date.now());
            }}>Start session</Button>
          </>}
          {!!started && <div className="my-3 flex flex-wrap gap-2">
            {added.map(exercise => (
              <Button type="button" key={exercise} variant={exercise === name ? "default" : "outline"}
                aria-pressed={exercise === name} className="h-auto max-w-full whitespace-normal [overflow-wrap:anywhere]" onClick={() => choose(exercise)}>
                {exercise} · {sets.filter(s => s.exercise_name === exercise).length}/{goals[exercise]?.count || "—"}
              </Button>
            ))}
          </div>}
              {timer && (
                <div className="rounded-xl bg-secondary p-3">
                  <TrainingClock
                    key={timer.id} remaining={remaining}
                    autoStart
                    restSeconds={timer.seconds}
                  />
                </div>
              )}
          <label className="font-semibold" htmlFor="session-exercise">Exercise</label>
            <select id="session-exercise"
              className={field}
              value={name}
              onChange={(e) => {
                const selected = e.target.value;
                if (selected && !names.includes(selected)) { addExercise(selected); choose(selected); }
                else choose(selected || added[0] || "");
              }}
            >
              <option value="">Choose a movement</option>
              {[...new Set(names)].filter(item => !list.some(m => m.name === item)).map(item =>
                <option key={item}>{item}</option>)}
              {list.map((m) => (
                <option key={m.id} disabled={!names.includes(m.name) && reserved + extraSets > 100}>{m.name}</option>
              ))}
            </select>
          {name && (
            <form key={name} onSubmit={log} className="mt-4 space-y-4 [overflow-wrap:anywhere]">
              {!!started && !prior.length && <ExerciseActions name={name} names={[...names,name]}
                count={reserved-(added.includes(name)?extraSets:0)} disabled={false}
                change={move=>{
                  if(move && (exerciseNotes.values[name]?.trim()||Object.keys(drafts[name]??{}).length) &&
                    !confirm("Replace "+name+" and clear its draft entries?"))return;
                  const next=added.filter(e=>e!==name);
                  setAdded(move?[...next,move.name]:next);
                  setDrafts({...drafts,[name]:{}});
                  exerciseNotes.setValues({...exerciseNotes.values,[name]:""});
                  setGoals({...goals,[name]:blank,...(move?{[move.name]:{...blank,count:String(extraSets)}}:{})});
                  choose(move?.name ?? next[0] ?? "");
                }} />}
              <h2 className="text-lg font-bold">{name}</h2>
              {notes === null && <p>Previous notes could not be loaded.</p>}
              <PreviousNote notes={notes} name={name} />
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
                              targetReps: String(m.reps),
                              targetKg: String(m.kg),
                            },
                          })
                        }
                      >
                        Use {m.kg} kg × {m.reps}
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
                  onChange={(e) => setRest(e.target.value)}
                />
              </label>
              {exerciseNotes.field(name)}
              <p className="text-sm">One note covers all sets. {owner ? "Select Save notes after finishing" : "Download after finishing"} to keep notes for logged exercises.</p>
              {!!started && nextExercise && prior.length >= Number(goal.count || extraSets) &&
                <Button type="button" className="w-full whitespace-normal [overflow-wrap:anywhere]"
                  onClick={() => choose(nextExercise)}>Next exercise · {nextExercise}</Button>}
              {!!started && (canLog ? (
                <>
                  <h2 className="text-xl font-bold">
                    Set {prior.length + 1}
                    {goal.count ? " · Target " + goal.count + " sets" : ""}
                  </h2>
                  {last && <p className="text-sm">Last session · {last.date} · {last.reps} reps × {last.kg} kg. Edit before logging.</p>}
                  {(goal.targetKg || goal.targetReps) && (
                    <p>
                      Target · {goal.targetReps || "—"} reps ·{" "}
                      {goal.targetKg || "—"} kg
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    {["reps", "kg"].map((key, i) => (
                      <label key={key} className="text-sm font-semibold">
                        {["Reps", "Load (kg)"][i]}
                        <input
                          name={key}
                          value={drafts[name]?.[key] ?? String((key==="reps"?last?.reps:last?.kg)??"")}
                          onChange={e => setDrafts({ ...drafts, [name]: { ...drafts[name], [key]: e.target.value } })}
                          className={field}
                          required
                          type="number"
                          inputMode={i === 0 ? "numeric" : "decimal"}
                          min={0}
                          max={[100, 10000][i]}
                          step={[1, 0.01][i]}
                        />
                      </label>
                    ))}
                  </div>
                  <p className="text-sm">
                    Use 0 kg for no external load.
                  </p>
                  <Button key="log" type="submit" className="w-full">Log set</Button>
                </>
              ) : (
                <p>
                  Set limit reached. Up to 20 per exercise and 100 per session, including reserved sets.
                </p>
              ))}
            </form>
          )}
        </section>
      )}
      {!!sets.length && (
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="text-xl font-bold">Recorded sets</h2>
          <ol className="divide-y">
            {sets.map((s) => (
              <li key={s.id} className="py-2 [overflow-wrap:anywhere]">
                <strong>
                  {s.exercise_name} · Set {s.set_number}
                </strong>
                <p>
                  {s.reps} reps · {s.weight} kg
                </p>
                {isBest(s,history,sets) && <p className="font-bold text-green-700 dark:text-green-400">★ Personal best · {s.weight} kg × {s.reps}</p>}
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
                variant="outline"
                onClick={() => {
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
            {status === "saving"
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
      {finished && <Recovery initialNotes={exerciseNotes.values} summary={summary} session={finished.id} owner={owner} names={sets.map(s=>s.exercise_name)} />}
    </div>
  );
}
