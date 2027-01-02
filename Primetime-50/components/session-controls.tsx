"use client";
import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requirements, type Slot } from "@/lib/weekly-plan";
import { extraSets, searchExercises } from "@/lib/exercise-search";

export function SessionControls({ cancelOnly, replace, names, count, disabled, blockAdd, onAdd, onCancel, checkpointed }: {
  replace?: string;
  cancelOnly?: boolean;
  names: string[];
  count: number;
  disabled?: boolean;
  blockAdd?: boolean;
  onAdd: (move: Slot["move"]) => void;
  onCancel: () => void;
  checkpointed?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const title = replace ? "Replace exercise" : "Add exercise";
  const full = count + extraSets > 100;
  const results = query.trim() ? searchExercises(query) : [];
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {!cancelOnly && <Button type="button" disabled={disabled || blockAdd || full} onClick={() => {
        dialog.current?.showModal();
        input.current?.focus();
      }}>
        {!replace && <Plus aria-hidden />} {title}
      </Button>}
      {!replace && <Button type="button" variant="outline" disabled={disabled} onClick={() => {
        const detail = checkpointed
          ? "Saved sets will stay as an incomplete record. Unsaved notes will be lost."
          : "Unsaved entries will be lost.";
        if (window.confirm("Cancel session? " + detail + " This workout won’t count as complete. You’ll need to start again.")) onCancel();
      }}>Cancel session</Button>}
      {full && <p className="text-sm">Adding three sets would exceed the 100-set limit.</p>}
      {!cancelOnly && <dialog ref={dialog} aria-label={title} onClose={() => setQuery("")}
        className="m-auto w-[94vw] max-w-md rounded-2xl border bg-card p-4 text-card-foreground backdrop:bg-black/60">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-bold">{title}</h2>
          <Button type="button" variant="ghost" onClick={() => dialog.current?.close()}>Close</Button>
        </div>
        <input ref={input} type="search" aria-label="Search exercises" placeholder="Type an exercise name"
          className="w-full rounded-lg border bg-background p-3 text-base"
          value={query} onChange={e => setQuery(e.target.value)} />
        <p className="py-2 text-sm" role="status">
          {!query.trim() ? "Type part of an exercise name." : results.length ? "Choose an exercise for 3 sets in this session only." : "No matches. Try another name."}
        </p>
        <div key={query} className="max-h-[42dvh] divide-y overflow-y-auto overscroll-contain">
          {results.map(move => {
            const present = names.includes(move.name);
            return <button key={move.id} type="button" disabled={present || disabled || blockAdd || full}
              className="block w-full rounded-lg p-3 text-left hover:bg-muted focus-visible:bg-muted disabled:opacity-60"
              onClick={() => { dialog.current?.close(); onAdd(move); }}>
              <span className="block font-semibold">{move.name}</span>
              <span className="text-sm text-muted-foreground">
                {present ? "Already in session" : requirements(move).join(" + ")}
              </span>
            </button>;
          })}
        </div>
      </dialog>}
    </div>
  );
}


export function ExerciseActions({names,name,count,disabled,change}:{
  names:string[];name:string;count:number;disabled:boolean;change:(move?:Slot["move"])=>void;
}){
  return <div className="flex flex-wrap items-center gap-2">
    <SessionControls names={names} replace={name} count={count} disabled={disabled}
      onAdd={change} onCancel={()=>{}} />
    <Button type="button" variant="outline" disabled={disabled} onClick={()=>{
      if(confirm("Remove "+name+" and its draft entries from this session?"))change();
    }}>Remove exercise</Button>
  </div>;
}
