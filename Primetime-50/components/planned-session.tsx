"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, LoaderCircle } from "lucide-react";
import { finishDay } from "@/app/builder/week";
import { nextDay,dayLink,type SavedWeek } from "@/lib/saved-week";
import { Button } from "@/components/ui/button";
import { Recovery, PreviousNote, usePreviousNotes, useExerciseNotes } from "@/components/recovery";
import { checkpointSession, storeSession } from "@/app/session/actions";
import { createClient } from "@/lib/supabase/browser";
import moves from "@/lib/movements.json";
import { plannedDraft, lastSet, isBest } from "@/lib/session-draft";
import { useSessionPause } from "./session-pause";
import { SessionControls, ExerciseActions } from "./session-controls";
import { extraSlot, sessionTarget } from "@/lib/exercise-search";
import { draftExample } from "@/lib/draft-examples";
import type { Slot } from "@/lib/weekly-plan";
import type { Entry, comparison } from "@/lib/session";

type Fields = { reps: string; weight: string };
type Row = {
  id: string;
  exercise_key: string;
  exercise_name: string;
  set_number: number;
};
const blank: Fields = { reps: "", weight: "" };
const field =
  "block w-full min-w-0 rounded-lg border bg-background p-2 text-base font-medium";
function clock(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

function Clocks({
  start,
  rest,
  skip,
  stop,
}: {
  start: number;
  rest: number;
  skip: () => void;
  stop: number;
}) {
  const [now, time] = useState(Date.now);
  useEffect(() => {
    if (stop) return;
    const interval = setInterval(() => time(Date.now()), 250);
    return () => clearInterval(interval);
  }, [stop]);
  const left = Math.max(0, Math.ceil((rest - Math.max(now, start)) / 1000));
  return (
    <div className="sticky top-[72px] z-20 grid grid-cols-2 divide-x divide-white/20 rounded-xl bg-zinc-950 py-3 text-white shadow-lg">
      <div className="pl-4">
        <p className="text-xs font-medium">Session elapsed</p>
        <div
          role="timer"
          aria-label="Session elapsed"
          className="text-3xl font-bold tabular-nums"
        >
          {clock(Math.max(0, Math.floor(((stop || now) - start) / 1000)))}
        </div>
      </div>
      <div className="relative pl-3">
        <p className="text-xs font-medium">Rest remaining</p>
        <div
          role="timer"
          aria-label="Rest remaining"
          className="text-3xl font-bold tabular-nums text-lime-400"
        >
          {clock(left)}
        </div>
        {!!left && (
          <button
            type="button"
            className="absolute bottom-0 right-1 min-h-11 px-2 text-xs underline"
            onClick={skip}
          >
            Skip
          </button>
        )}
        {!!rest && !left && (
          <span
            role="status"
            className="absolute bottom-2 right-2 text-xs text-lime-400"
          >
            Done
          </span>
        )}
      </div>
    </div>
  );
}

function exerciseGroup(slot: Slot, added = false) {
  const key = crypto.randomUUID(),
    target = sessionTarget(slot, added);
  return {
    slot, added,
    key,
    target,
    rows: Array.from({ length: target.count }, (_, i) => ({
      id: crypto.randomUUID(),
      exercise_key: key,
      exercise_name: slot.move.name,
      set_number: i + 1,
    })),
  };
}

export function PlannedSession({
  plan,
  owner,
  history,
  previous,
  onBack, savedWeek, onCompleted,
}: {
  savedWeek?: SavedWeek; onCompleted?:(week:SavedWeek)=>void;
  plan: { day: string; slots: Slot[] };
  owner?: string;
  history: ReturnType<typeof comparison>["best"] | null;
  previous?: ReturnType<typeof comparison>["previous"];
  onBack: () => void;
}) {
  const [session, setSession] = useState(() => ({
    id: crypto.randomUUID(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    start: Date.now(),
  }));
  const [start,setStart] = useState(session.start);
  const [groups, setGroups] = useState(() => plan.slots.map(slot => exerciseGroup(slot)));
  function addExercise(move: Slot["move"]) {
    const group = exerciseGroup(extraSlot(move), true);
    setGroups(current => [...current, group]);
    requestAnimationFrame(() => {
      const section = document.getElementById(group.key);
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: "start" });
    });
  }
  const [fields, setFields] = useState<Record<string, Fields>>({});
  const [entries, setEntries] = useState<Entry[]>([]);
  const [timed, setTimed] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const [rests, setRests] = useState<Record<string, string>>({});
  const [rest, setRest] = useState(0);
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState("");
  const [edit, setEdit] = useState("");
  const [changed, setChanged] = useState(false);
  const notes = usePreviousNotes(owner);
  const exerciseNotes = useExerciseNotes();
  const [notesDirty, setNotesDirty] = useState(false);
  const [marked,setMarked]=useState<SavedWeek>();
  const next=marked && nextDay(marked);
  const [markError,setMarkError]=useState(false);
  async function advance(){
    if(!owner||!savedWeek)return;
    setBusy("advance");
    const ok=await finishDay(owner,savedWeek.id,plan.day).catch(()=>false);
    setBusy("");
    setMarkError(!ok);
    if(ok){
      const updated={...savedWeek,completed:[...new Set([...savedWeek.completed,plan.day])]};
      setMarked(updated);
      onCompleted?.(updated);
    }
  }
  const [stop, setStop] = useState(0);
  const [work, setWork] = useState<{ key: string; end: number } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const done = entries.length + timed.length;
  const total = groups.reduce((n, g) => n + g.rows.length, 0);
  const pause = useSessionPause(owner && savedWeek ? owner : undefined, plan.day, savedWeek?.id ?? null, plannedDraft, () => {
    const now = Date.now();
    return {id:session.id, timezone:session.timezone, start:session.start, elapsed:now-start,
      sets:entries, revision, fields, timed, rests, notes:exerciseNotes.values, restLeft:Math.max(0,rest-now),
      work:work && {key:work.key,left:Math.max(0,work.end-now)},
      groups:groups.map(g=>({key:g.key,added:g.added,ids:g.rows.map(r=>r.id),
        moveId:g.slot.move.id,minutes:g.slot.minutes,style:g.slot.style}))};
  }, draft=>{
    const now=Date.now();
    const restored=draft.groups.map(g=>{
      const move=moves.find(m=>m.id===g.moveId)!;
      const slot={move,minutes:g.minutes,style:g.style};
      return {slot,key:g.key,added:g.added,target:sessionTarget(slot,g.added),
        rows:g.ids.map((id,i)=>({id,exercise_key:g.key,exercise_name:move.name,set_number:i+1}))};
    });
    setGroups(restored);setSession({id:draft.id,timezone:draft.timezone,start:draft.start});
    setStart(now-draft.elapsed);setFields(draft.fields);setEntries(draft.sets);setTimed(draft.timed);
    setRevision(draft.revision);setRests(draft.rests);exerciseNotes.setValues(draft.notes);
    setRest(draft.restLeft ? now+draft.restLeft : 0);
    setWork(draft.work ? {key:draft.work.key,end:now+draft.work.left}:null);
    setSeconds(Math.ceil((draft.work?.left??0)/1000));
  },onBack);
  const warn = notesDirty ||
    (!stop && (exerciseNotes.dirty || groups.some(g => g.added) || done > 0 || !!busy || Object.keys(fields).length > 0)) ||
    (!!stop && (!owner || !!timed.length));
  useEffect(() => {
    if (!owner) return;
    const { data } = createClient().auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT" || s?.user.id !== owner) setChanged(true);
    });
    return () => data.subscription.unsubscribe();
  }, [owner]);
  useEffect(() => {
    if (!warn || changed || (pause.paused && owner && savedWeek)) return;
    function alertLeave(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", alertLeave);
    return () => window.removeEventListener("beforeunload", alertLeave);
  }, [warn, changed,pause.paused,owner,savedWeek]);
  useEffect(() => {
    if (!work || pause.paused) return;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((work.end - Date.now()) / 1000));
      setSeconds(left);
      if (!left) setWork(null);
    }, 200);
    return () => clearInterval(timer);
  }, [work,pause.paused]);
  if (changed)
    return <p role="alert">Account changed. Reload before continuing.</p>;
  if(pause.panel)return pause.panel;
  function values(row:Row){
    const prior=lastSet(previous,row.exercise_name,row.set_number);
    return fields[row.id] ?? (prior ? {reps:String(prior.reps??""),weight:String(prior.kg??"")} : blank);
  }
  const record = { id: session.id, timezone: session.timezone, sets: entries };
  async function tick(row: Row, isTimed: boolean, delay: number) {
    if (busy || stop) return;
    if (isTimed) {
      if (timed.includes(row.id)) {
        setTimed(timed.filter((id) => id !== row.id));
        setRest(0);
        return;
      }
      setTimed([...timed, row.id]);
    } else {
      const f = values(row);
      const entry = {
        ...row,
        reps: Number(f.reps),
        weight: Number(f.weight),
        rpe: null,
      };
      const next = [...entries.filter((s) => s.id !== row.id), entry];
      if (owner) {
        setBusy(row.id);
        const ok = await checkpointSession(
          owner,
          { ...record, sets: next },
          revision,
        ).catch(() => false);
        setBusy("");
        if (!ok) {
          setFailed(row.id);
          return;
        }
        setRevision(revision + 1);
      }
      setEntries(next);
      setEdit("");
      setFailed("");
    }
    setWork(null);
    setRest(delay ? Date.now() + delay * 1000 : 0);
  }
  async function finish() {
    if (!done || busy || edit || stop) return;
    if (
      done < total &&
      !window.confirm(
        "Finish with " +
          done +
          " of " +
          total +
          " sets and rounds checked? Only checked rows will be included.",
      )
    )
      return;
    const end = Date.now();
    if (owner && entries.length) {
      setBusy("finish");
      const ok = await storeSession(owner, record).catch(() => false);
      setBusy("");
      if (!ok) {
        setFailed("finish");
        return;
      }
    }
    setFailed("");
    setWork(null);
    setRest(0);
    await advance();
    setStop(end);
    window.scrollTo(0, 0);
  }
  const summary = [
    plan.day + " workout",
    new Date(session.start).toLocaleString(),
    clock(Math.floor((stop - start) / 1000)) + " elapsed",
    ...entries.map(
      (e) =>
        e.exercise_name +
        " #" +
        e.set_number +
        " · " +
        e.reps +
        " reps · " +
        e.weight +
        " kg",
    ),
    ...groups.flatMap((g) =>
      g.rows
        .filter((r) => timed.includes(r.id))
        .map((r) => r.exercise_name + " · Round " + r.set_number + " complete"),
    ),
  ].join("\n");
  return (
    <div className="mx-auto max-w-2xl space-y-4" inert={pause.busy}>
      <Button
        variant="outline"
        disabled={!!busy}
        onClick={() => {
          if (
            !warn ||
            window.confirm(
              "Leave without pausing? Unfinished changes will be lost.",
            )
          )
            onBack();
        }}
      >
        Back to my week
      </Button>
      {!stop && pause.button(!!busy || !!edit || !!failed || !groups.length)}
      <h1 className="text-3xl font-bold">
        {stop ? "Session summary" : plan.day + " workout"}
      </h1>
      <Clocks
        key={rest}
        start={start}
        stop={stop}
        rest={rest}
        skip={() => setRest(0)}
      />
      <div className="space-y-2">
        <div className="flex justify-between font-semibold">
          <span>
            {done} of {total} complete
          </span>
          <span>{total ? Math.round((100 * done) / total) : 0}%</span>
        </div>
        <div className="h-2 rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-green-500"
            style={{ width: (100 * done) / (total || 1) + "%" }}
          />
        </div>
      </div>
      {stop ? (
        <section className="space-y-3">
          {markError && <div role="alert">Week progress not confirmed. Check your current plan in Train. <Button disabled={!!busy} onClick={advance}>Retry week update</Button></div>}
          {marked && <div className="rounded-xl border p-4">
            <p className="font-bold">✓ {plan.day} complete</p>
            {next ? <Link className="start mt-2" href={dayLink(marked.id,next.day)}
              onClick={e=>{if(warn&&!window.confirm("Leave without saving any outstanding notes or downloading timed rounds?"))e.preventDefault();}}>
              Next workout · {next.day}
            </Link> : <Link className="underline" href="/workout">Week complete · View my week</Link>}
          </div>}
          {entries.filter(e=>isBest(e,history,entries)).map(e=>
            <p key={e.id} className="font-bold text-green-700 dark:text-green-400">★ Personal best · {e.exercise_name} · {e.weight} kg × {e.reps}</p>)}
          {owner && entries.length > 0 && (
            <Link className="underline" href={"/progress?id=" + session.id}>
              View saved sets in Progress
            </Link>
          )}
          {(!owner || timed.length > 0) && (
            <p>
              Download your notes to keep{" "}
              {owner ? "timed rounds" : "this guest workout"}.
            </p>
          )}
          <p className="whitespace-pre-line rounded-xl border p-4">{summary}</p>
          <Recovery initialNotes={exerciseNotes.values} summary={summary} session={session.id} owner={owner} onDirty={setNotesDirty}
            names={[...entries.map(s=>s.exercise_name),...groups.filter(g=>g.rows.some(r=>timed.includes(r.id))).map(g=>g.slot.move.name)]} />
        </section>
      ) : (
        <>
          <p className="text-sm">
            Previous values are editable. Best loads compare the same reps across your last 100 completed workouts. Confirm your actual reps and load in kg (0 for
            bodyweight). Tick each row to start rest.{" "}
            {owner
              ? "Green ticks confirm saved rep sets. Finish to add them to Progress. Timed rounds are download only."
              : "Guest workout · Ticks stay on this page. Download after finishing."}
          </p>
          <p className="text-sm">Notes apply to all sets of an exercise. {owner ? "Select Save notes after finishing" : "Download after finishing"} to keep notes for checked exercises.</p>
          {notes === null && <p>Previous notes could not be loaded.</p>}
          {owner && !history && <p>Previous sets could not be loaded.</p>}
          <SessionControls names={groups.map(g => g.slot.move.name)} count={total}
            disabled={!!busy || failed === "finish"} blockAdd={!!edit || !!failed} onAdd={addExercise}
            checkpointed={!!owner && (entries.length > 0 || !!failed)} onCancel={onBack} />
          {!groups.length && <p>Add an exercise to continue.</p>}
          {groups.map(({ slot, key, target, rows, added }) => {
            const name = slot.move.name;
            const delay = rests[key] ?? String(target.rest);
            const validDelay = /^\d+$/.test(delay) && Number(delay) <= 3600;
            return (
              <section
                key={key}
                id={key} tabIndex={-1}
                aria-label={name}
                className="scroll-mt-48 space-y-3 rounded-2xl border bg-card p-3 sm:p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {slot.style}
                    </p>
                    <h2 className="text-lg font-bold leading-tight">{name}</h2>
                    <p className="mt-1 text-sm">
                      {added ? target.count + " sets" + (target.work ? " × " + target.work + " sec" : "") : draftExample(slot).split(" · ")[0]}
                    </p>
                  </div>
                  <label className="w-20 shrink-0 text-xs font-semibold">
                    Rest (sec)
                    <input
                      className={field}
                      type="number"
                      min="0"
                      max="3600"
                      inputMode="numeric"
                      value={delay}
                      onChange={(e) =>
                        setRests({ ...rests, [key]: e.target.value })
                      }
                    />
                  </label>
                </div>
                {!rows.some(r=>timed.includes(r.id)||entries.some(s=>s.id===r.id)) &&
                  <ExerciseActions name={name} names={groups.map(g=>g.slot.move.name)}
                    disabled={!!busy||!!edit||!!failed} count={total-rows.length}
                    change={move=>{
                      if(move && (exerciseNotes.values[name]?.trim()||rows.some(r=>fields[r.id])) &&
                        !confirm("Replace "+name+" and clear its draft entries?"))return;
                      const replacement=move && exerciseGroup(extraSlot(move),true);
                      setGroups(groups.flatMap(g=>g.key!==key?[g]:replacement?[replacement]:[]));
                      setFields(Object.fromEntries(Object.entries(fields).filter(([id])=>!rows.some(r=>r.id===id))));
                      exerciseNotes.setValues({...exerciseNotes.values,[name]:""});
                      if(work?.key===key)setWork(null);
                    }} />}
                <PreviousNote notes={notes} name={name} />
                {exerciseNotes.field(name, busy === "finish" || busy === "advance")}
                {!validDelay && (
                  <p role="alert">Enter 0–3600 whole seconds for rest.</p>
                )}
                {target.side && (
                  <p className="text-xs">Log total reps across both sides.</p>
                )}
                {!!target.work && (
                  <Button
                    variant="secondary"
                    disabled={!!busy}
                    onClick={() => {
                      if (work?.key === key) {
                        setWork(null);
                        return;
                      }
                      setSeconds(target.work);
                      setWork({ key, end: Date.now() + target.work * 1000 });
                    }}
                  >
                    {work?.key === key
                      ? "Stop work · " + clock(seconds)
                      : "Start " + target.work + " sec work timer"}
                  </Button>
                )}
                {rows.map((row) => {
                  const id = row.id,
                    saved = entries.find((s) => s.id === id),
                    checked = (!!saved && edit !== id) || timed.includes(id);
                  const label =
                    name +
                    " " +
                    (target.work ? "round " : "set ") +
                    row.set_number;
                  const data = values(row);
                  const prior = lastSet(previous,name,row.set_number);
                  const best = history?.find(
                    (s) => s.name === name && s.reps === saved?.reps,
                  );
                  const locked =
                    !!busy ||
                    !!(failed && failed !== id) ||
                    !!(edit && edit !== id);
                  return (
                    <div
                      key={id}
                      className={
                        "rounded-xl p-2 " +
                        (checked
                          ? "bg-green-500/10 ring-1 ring-green-500/50"
                          : "bg-muted/60")
                      }
                    >
                      <form
                        className="flex items-end gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!checked && !locked && validDelay)
                            void tick(row, !!target.work, Number(delay));
                        }}
                      >
                        <span className="flex h-11 min-w-6 items-center text-sm font-bold">
                          {target.work ? "Round " : ""}
                          {row.set_number}
                        </span>
                        {target.work ? (
                          <span className="flex h-11 flex-1 items-center text-sm">
                            {target.work} sec
                          </span>
                        ) : (
                          (["reps", "weight"] as const).map((k, i) => (
                            <label
                              key={k}
                              className="min-w-0 flex-1 text-xs font-medium"
                            >
                              {["Reps", "kg"][i]}
                              <input
                                aria-label={
                                  label + " " + ["reps", "kg"][i]
                                }
                                className={field}
                                type="number"
                                inputMode={i ? "decimal" : "numeric"}
                                required
                                min={0}
                                max={[100, 10000][i]}
                                step={[1, 0.01][i]}
                                readOnly={checked || !!failed || !!busy}
                                value={data[k]}
                                onChange={(e) =>
                                  setFields({
                                    ...fields,
                                    [id]: { ...data, [k]: e.target.value },
                                  })
                                }
                              />
                            </label>
                          ))
                        )}
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          aria-label={label}
                          disabled={locked || !validDelay}
                          className={
                            "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 " +
                            (checked
                              ? "border-green-500 bg-green-500 text-black"
                              : "border-muted-foreground/60 bg-background")
                          }
                          onClick={(e) => {
                            if (checked && saved) {
                              setEdit(id);
                              return;
                            }
                            if (checked) void tick(row, true, 0);
                            else e.currentTarget.form?.requestSubmit();
                          }}
                        >
                          {busy === id ? (
                            <LoaderCircle className="animate-spin" />
                          ) : checked ? (
                            <Check strokeWidth={3} />
                          ) : null}
                        </button>
                      </form>
                      {edit === id && (
                        <p className="mt-2 text-sm">
                          Edit values and tick to update.{" "}
                          {!failed && (
                            <button
                              className="underline"
                              disabled={!!busy}
                              onClick={() => {
                                setFields({
                                  ...fields,
                                  [id]: {
                                    reps: String(saved?.reps),
                                    weight: String(saved?.weight),
                                  },
                                });
                                setEdit("");
                              }}
                            >
                              Cancel edit
                            </button>
                          )}
                        </p>
                      )}
                      {failed === id && (
                        <p role="alert" className="mt-2 text-sm">
                          Save not confirmed. Check your connection and tick
                          again to retry.
                        </p>
                      )}
                      {!target.work && prior && (
                        <p className="mt-1 text-xs">
                          Last session · {prior.date} · {prior.reps} reps × {prior.kg} kg
                          {saved && checked
                            ? " · Change " +
                              Number(
                                ((saved.weight ?? 0) - (prior.kg ?? 0)).toFixed(
                                  2,
                                ),
                              ) +
                              " kg, " +
                              ((saved.reps ?? 0) - (prior.reps ?? 0)) +
                              " reps"
                            : ""}
                        </p>
                      )}
                      {saved && checked && isBest(saved,history,entries) &&
                        <p className="mt-1 font-bold text-green-700 dark:text-green-400">★ Personal best · {saved.weight} kg × {saved.reps}</p>}
                      {best && checked && (
                        <p className="text-xs">
                          Previous best at {best.reps} reps · {best.kg} kg
                        </p>
                      )}
                    </div>
                  );
                })}
              </section>
            );
          })}
          {failed === "finish" && (
            <p role="alert">
              Finish not confirmed. Retry to check the saved workout.
            </p>
          )}
          <Button
            className="w-full"
            size="lg"
            disabled={
              !done || !!busy || !!edit || !!(failed && failed !== "finish")
            }
            onClick={finish}
          >
            {busy === "finish"
              ? "Saving…"
              : failed === "finish"
                ? "Retry finish"
                : "Finish session"}
          </Button>
        </>
      )}
    </div>
  );
}
