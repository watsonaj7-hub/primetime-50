"use client";
import { ExerciseSearch } from "@/components/exercise-search";
import { searchExercises } from "@/lib/exercise-search";
import { requirements } from "@/lib/weekly-plan";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { manualExercise, moveExercise } from "@/lib/manual-workout";
import { Button } from "./ui/button";

type Props = {
  names: string[];
  previous: string[];
  full: boolean;
  add: (name: string) => void;
};

const library = searchExercises("").map(move => ({ name: move.name, detail: requirements(move).join(" + ") }));
const known = new Set(library.map(item => item.name.toLowerCase()));

export function ManualEntry({ names, previous, full, add }: Props) {
  const recent = previous.filter(name => !known.has(name.toLowerCase()))
    .map(name => ({name, detail:"Your history"}));
  const items = [...recent, ...library].filter(item => !names.includes(item.name));
  return <div className="mb-4">
    <p className="font-bold">Exercise name</p>
    <ExerciseSearch label="Exercise name" items={items} disabled={full}
      onChoose={item => add(item.name)}
      onCreate={value => {
        const result = manualExercise(value, names, previous);
        if (!result.name) return result.error;
        add(result.name);
      }}/>
    <p className="text-sm text-muted-foreground">Choose a match or use Add for a custom name.</p>
  </div>;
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
