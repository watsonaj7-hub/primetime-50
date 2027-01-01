"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export function phaseAt(seconds: number, work: number, rest: number, rounds: number) {
  const cycle = work + rest;
  const round = Math.floor(seconds / cycle) + 1;
  const offset = seconds % cycle;
  const recovery = offset >= work;
  if (round > rounds || (round === rounds && recovery && work > 0))
    return { label: "Complete", left: 0 };
  return {
    label: (recovery ? "Rest" : "Work") + (work ? " · Round " + round + " of " + rounds : ""),
    left: (recovery ? cycle : work) - offset
  };
}

export function TrainingClock({ restSeconds, autoStart = false, initial, remaining }: { remaining?: { current: number }; initial?: number[]; restSeconds?: number; autoStart?: boolean }) {
  const single = restSeconds !== undefined;
  const [values, setValues] = useState(initial?.map(String) ?? ["", "", ""]);
  const [elapsed, setElapsed] = useState(0);
  const [start, setStart] = useState<number | null>(() => autoStart ? Date.now() : null);
  const [paused, setPaused] = useState(false);
  const [work, rest, rounds] = single ? [0, restSeconds, 1] : values.map(Number);
  const valid = single ? rest > 0 : values.every((v,i) => /^\d+$/.test(v) && +v > 0 && +v <= (i === 2 ? 99 : 3600));
  const phase = valid ? phaseAt(Math.floor(elapsed / 1000), work, rest, rounds) : null;
  const done = phase?.left === 0;
  const running = start !== null && !done;
  useEffect(() => {
    if (!running || start === null) return;
    const tick = () => setElapsed(Math.max(0, Date.now() - start));
    const id = window.setInterval(tick, 200);
    return () => clearInterval(id);
  }, [start, running]);
  function reset() { setStart(null); setPaused(false); setElapsed(0); }
  useEffect(()=>{
    if(remaining)remaining.current=phase?.left??0;
  },[remaining,phase?.left]);
  if (single && !valid) return null;
  const left = phase?.left ?? 0;
  return <section className="space-y-3" aria-label={single ? "Rest timer" : "Interval timer"}>
    {!single && <div className="grid grid-cols-3 gap-2">
      {["Work (sec)", "Rest (sec)", "Rounds"].map((label,i) =>
        <label key={label} className="text-sm font-semibold">{label}
          <input className="mt-1 block min-h-11 w-full rounded-lg border bg-card px-2 text-base text-foreground" inputMode="numeric" value={values[i]} disabled={running || paused}
            onChange={e => {reset(); setValues(values.map((v,j) => j===i ? e.target.value : v));}} />
        </label>)}
    </div>}
    {!valid && <p className="text-sm">Enter 1–3600 seconds per phase and 1–99 rounds. The last work period ends the timer.</p>}
    <div className="flex flex-wrap items-center gap-3">
      {phase && <div className="mr-auto"><span role="status" className="block text-sm font-semibold">{paused ? "Paused · " : ""}{phase.label}</span>
        <span role="timer" className="text-3xl font-bold tabular-nums">{String(Math.floor(left/60)).padStart(2,"0")}:{String(left%60).padStart(2,"0")}</span></div>}
      <Button type="button" disabled={!valid} variant="secondary" onClick={()=>{
        if (running) {setStart(null);setPaused(true);}
        else {const ms=done?0:elapsed;setElapsed(ms);setStart(Date.now()-ms);setPaused(false);}
      }}>{running ? "Pause" : paused ? "Resume" : done ? "Restart" : single ? "Start rest" : "Start timer"}</Button>
      <Button type="button" variant="outline" onClick={reset}>Reset</Button>
    </div>
  </section>;
}
