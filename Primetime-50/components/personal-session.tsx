"use client";
import { ManualEntry, ExerciseOrder } from "./manual-workout";
import { useSessionPause } from "./session-pause";
import { personalDraft, isBest, lastSet } from "@/lib/session-draft";
import type { comparison } from "@/lib/session";
import { ExerciseActions, SessionControls } from "./session-controls";
import { extraSets } from "@/lib/exercise-search";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
import { Clocks } from "./session-clocks";
import { Recovery, PreviousNote, usePreviousNotes, useExerciseNotes } from "@/components/recovery";
import { storeSession } from "@/app/session/actions";
import { createClient } from "@/lib/supabase/browser";
import { type Entry, type Session } from "@/lib/session";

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

  const [goals, setGoals] = useState<Record<string, typeof blank>>({});

  const [sets, setSets] = useState<Entry[]>([]);
  const [rest, setRest] = useState("90");
  const [until, setUntil] = useState(0);
  const [finished, finish] = useState<Session | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "retry">(
    "idle",
  );
  const [changed, setChanged] = useState(false);
  const [started, setStarted] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const pause = useSessionPause(owner,"Personal",null,personalDraft,()=>({
    name:added[0] ?? "",added,drafts,goals,rest,sets,notes:exerciseNotes.values,elapsed:Date.now()-started,
    restLeft:Math.max(0,until-Date.now()),
  }), draft=>{
    const names = [...new Set([...draft.added,...draft.sets.map(s=>s.exercise_name),draft.name].filter(Boolean))];
    // Older pauses held only the next unfinished row for each exercise.
    const restored = {...draft.drafts};
    for (const name of names) {
      const data = restored[name];
      if (data && ("reps" in data || "kg" in data)) {
        const next = draft.sets.filter(s=>s.exercise_name===name).length+1;
        restored[name] = { [next+":reps"]:data.reps??"", [next+":kg"]:data.kg??"" };
      }
    }
    setAdded(names);setDrafts(restored);setGoals(draft.goals);
    setSets(draft.sets);setRest(draft.rest);exerciseNotes.setValues(draft.notes);
    setElapsed(Math.floor(draft.elapsed/1000));setStarted(Date.now()-draft.elapsed);
    setUntil(draft.restLeft ? Date.now()+draft.restLeft : 0);
  },onCancel,!!started && !finished && !changed);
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
  const names = added;
  function countFor(name: string) {
    const count = Number(goals[name]?.count);
    const highest = Math.max(0,...sets.filter(s=>s.exercise_name===name).map(s=>s.set_number));
    return Math.max(highest, Number.isInteger(count) && count > 0 && count <= 20 ? count : extraSets);
  }
  const reserved = added.reduce((sum,name)=>sum+countFor(name),0);
  function addExercise(exercise: string) {
    if (reserved + extraSets > 100 || names.includes(exercise)) return;
    setAdded([...added, exercise]);
    setGoals({ ...goals, [exercise]: { ...blank, count: String(extraSets) } });

  }
  function removeExercise(exercise: string) {
    if ((exerciseNotes.values[exercise]?.trim() || Object.keys(drafts[exercise] ?? {}).length) &&
        !confirm("Remove " + exercise + " and its draft entries?")) return;
    const next = added.filter(item => item !== exercise);
    setAdded(next);
    setDrafts({ ...drafts, [exercise]: {} });
    exerciseNotes.setValues({ ...exerciseNotes.values, [exercise]: "" });
    setGoals({ ...goals, [exercise]: blank });

  }
  const volume = sets.reduce((n, s) => n + (s.reps ?? 0) * (s.weight ?? 0), 0);
  function uncheck(row: Entry) {
    setSets(sets.filter(s=>s.id!==row.id));
    const name = row.exercise_name;
    setDrafts({...drafts,[name]:{...drafts[name],
      [row.set_number+":reps"]:String(row.reps),[row.set_number+":kg"]:String(row.weight)}});
    setUntil(0);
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
    setUntil(0);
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
            {started ? "Enter reps and kg, then tick each completed set. Use 0 kg for bodyweight. Untick a set to edit it." :
              "Add exercises by name or pick from the library. Arrange them in order, then start your session. Each exercise starts with a target of 3 sets."}
          </p>
          {!!started && <div className="mb-3">{pause.button(false)}</div>}
          <ManualEntry names={names} previous={Object.keys(previous ?? {})}
            full={reserved + extraSets > 100} add={addExercise} />
          <SessionControls cancelOnly names={names} count={reserved}
            onCancel={onCancel} onAdd={move => addExercise(move.name)} />
          {!started && added.length > 0 && <>
            <ExerciseOrder items={added} reorder={setAdded}
              remove={removeExercise} />
            <label className="mb-4 block text-sm">Automatic rest (seconds)
              <input className={field} type="number" min={0} max={3600} value={rest}
                onChange={e=>setRest(e.target.value)}/>
            </label>
            <Button type="button" disabled={!Number.isInteger(+rest)||+rest<0||+rest>3600} className="mb-4 w-full" onClick={() => {
              setStarted(Date.now());
              requestAnimationFrame(()=>document.getElementById("manual-cards")?.scrollIntoView({block:"start"}));
            }}>Start session</Button>
          </>}
        </section>
      )}
      {!!started && !finished && <div id="manual-cards" className="scroll-mt-20 space-y-4">
        <Clocks key={until} start={started} stop={0} rest={until} skip={()=>setUntil(0)}/>
        {added.map((name,index)=>{
          const prior = sets.filter(s=>s.exercise_name===name);
          const goal = goals[name] ?? blank;
          const count = countFor(name);
          const matches = history?.filter(row=>row.name===name);
          const data = drafts[name] ?? {};
          const delay = data.rest ?? rest;
          const valid = Number.isInteger(+delay) && +delay >= 0 && +delay <= 3600;
          const update = (key:string,value:string) => setDrafts({...drafts,[name]:{...data,[key]:value}});
          return <section key={name} aria-label={name}
              className="scroll-mt-48 space-y-3 rounded-2xl border bg-card p-3 sm:p-5 [overflow-wrap:anywhere]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase text-muted-foreground">Exercise {index+1} of {added.length}</p>
                <h2 className="text-lg font-bold leading-tight">{name}</h2>
                <p className="mt-1 text-sm">{prior.length} of {count} sets</p>
              </div>
              <label className="w-20 shrink-0 text-xs font-semibold">Rest (sec)
                <input className={field} type="number" min={0} max={3600} value={delay}
                  onChange={e=>update("rest",e.target.value)}/>
              </label>
            </div>
            {!valid && <p role="alert">Use a whole rest time from 0 to 3600 seconds.</p>}
            {!prior.length && <ExerciseActions name={name} names={names} count={reserved-count} disabled={false}
              change={move=>{
                if(move && (exerciseNotes.values[name]?.trim() || Object.keys(data).length) &&
                  !confirm("Replace "+name+" and clear its draft entries?"))return;
                setAdded(added.flatMap(item=>item!==name?[item]:move?[move.name]:[]));
                setDrafts({...drafts,[name]:{}});
                exerciseNotes.setValues({...exerciseNotes.values,[name]:""});
                setGoals({...goals,[name]:blank,...(move?{[move.name]:{...blank,count:String(extraSets)}}:{})});
              }}/>}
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
                          min={i === 0 ? Math.max(1,...prior.map(s=>s.set_number)) : i === 2 ? 0 : 1}
                          step={i === 2 ? 0.01 : 1}
                          max={[Math.min(20,100-reserved+count), 100, 10000][i]}
                          value={goal[k]}
                          onChange={(e) =>
                            setGoals({
                              ...goals,
                              [name]: { ...goal, [k]: k==="count" && e.target.value && !e.target.validity.valid ? goal.count : e.target.value },
                            })
                          }
                        />
                      </label>
                    ),
                  )}
                </div>
              </details>
            {exerciseNotes.field(name)}
            {Array.from({length:count},(_,i)=>{
              const number = i+1;
              const label = name+" set "+number;
              const saved = prior.find(s=>s.set_number===number);
              const last = lastSet(previous,name,number);
              const reps = saved?.reps ?? data[number+":reps"] ?? last?.reps ?? "";
              const kg = saved?.weight ?? data[number+":kg"] ?? last?.kg ?? "";
              return <div key={number} className={"scroll-mt-48 rounded-xl p-2 "+(saved?"bg-green-500/10":"bg-muted/60")}>
                <form className="flex items-end gap-2" onSubmit={e=>{
                  e.preventDefault();
                  if(saved || !valid || sets.length>=100)return;
                  setSets([...sets,{id:crypto.randomUUID(),exercise_key:prior[0]?.exercise_key??crypto.randomUUID(),
                    exercise_name:name,set_number:number,reps:Number(reps),weight:Number(kg),rpe:null}]);
                  setUntil(+delay ? Date.now()+Number(delay)*1000 : 0);
                }}>
                  <span className="flex h-11 min-w-6 items-center text-sm font-bold">{number}</span>
                  {(["reps","kg"] as const).map(key=>
                    <label key={key} className="min-w-0 flex-1 text-xs font-medium">
                      {key==="reps"?"Reps":"kg"}
                      <input aria-label={label+" "+key} type="number" required readOnly={!!saved}
                        className="block w-full min-w-0 rounded-lg border bg-background p-2 text-base font-medium"
                        inputMode={key==="reps"?"numeric":"decimal"} min={0} max={key==="reps"?100:10000}
                        step={key==="reps"?1:0.01} value={key==="reps"?reps:kg}
                        onChange={e=>update(number+":"+key,e.target.value)}/>
                    </label>)}
                  <button type="button" role="checkbox" aria-checked={!!saved} aria-label={label}
                    disabled={!saved && (!valid || sets.length>=100)}
                    className={"flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 "+
                      (saved?"border-green-500 bg-green-500 text-black":"border-muted-foreground/60 bg-background")}
                    onClick={e=>saved?uncheck(saved):e.currentTarget.form?.requestSubmit()}>
                    {saved && <Check strokeWidth={3}/>}
                  </button>
                </form>
                {last && <p className="mt-1 text-xs">Last session · {last.date} · {last.reps} reps × {last.kg} kg</p>}
                {saved && isBest(saved,history,sets) && <p className="text-sm font-bold">★ Personal best</p>}
              </div>;
            })}
            {count<20 && reserved<100 && <Button variant="outline" type="button"
              onClick={()=>setGoals({...goals,[name]:{...goal,count:String(count+1)}})}>Add set</Button>}
          </section>;
        })}
      </div>}
      {!!sets.length && (
        <section className="space-y-3 rounded-xl border bg-card p-4">
          {finished && <>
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
          </ol></>}
          {!finished && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  uncheck(sets[sets.length-1]);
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
