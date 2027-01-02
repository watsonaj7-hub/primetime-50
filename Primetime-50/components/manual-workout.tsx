"use client";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { manualExercise, moveExercise } from "@/lib/manual-workout";
import { Button } from "./ui/button";

type Props = {
  names: string[];
  previous: string[];
  full: boolean;
  add: (name: string) => void;
};

export function ManualEntry({ names, previous, full, add }: Props) {
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  return (
    <form className="mb-4 space-y-2" onSubmit={event => {
      event.preventDefault();
      if (full || !input.current) return;
      const result = manualExercise(input.current.value, names, previous);
      if (!result.name) return setError(result.error ?? "Check the exercise name.");
      add(result.name);
      input.current.value = "";
      input.current.focus();
      setError("");
    }}>
      <label htmlFor="manual-exercise" className="block font-bold">Exercise name</label>
      <div className="flex gap-2">
        <input id="manual-exercise" ref={input} required maxLength={100} disabled={full}
          placeholder="e.g. Landmine row" autoComplete="off" enterKeyHint="done"
          onChange={() => setError("")} aria-invalid={!!error}
          className="min-w-0 flex-1 rounded-lg border bg-background p-3 text-base" />
        <Button type="submit" disabled={full}>Add</Button>
      </div>
      {error && <p role="alert" className="text-sm font-semibold">{error}</p>}
    </form>
  );
}

export function ExerciseOrder({ items, reorder, remove }: {
  items: string[];
  reorder: (items: string[]) => void;
  remove: (name: string) => void;
}) {
  return (
    <ol aria-label="Workout order" className="my-4 divide-y rounded-xl border px-2">
      {items.map((item, i) => (
        <li key={item} className="flex items-center gap-1 py-2">
          <span className="min-w-0 flex-1 pl-1 font-semibold [overflow-wrap:anywhere]">{i + 1}. {item}</span>
          {([-1, 1] as const).map(direction => (
            <Button key={direction} type="button" size="icon" variant="ghost" className="shrink-0"
              aria-label={`Move ${item} ${direction === -1 ? "up" : "down"}`}
              disabled={!items[i + direction]} onClick={() => reorder(moveExercise(items, i, direction))}>
              {direction === -1 ? <ArrowUp size={18}/> : <ArrowDown size={18}/>}
            </Button>
          ))}
          <Button type="button" size="icon" variant="ghost" className="shrink-0"
            aria-label={`Remove ${item}`} onClick={() => remove(item)}><X size={18}/></Button>
        </li>
      ))}
    </ol>
  );
}
