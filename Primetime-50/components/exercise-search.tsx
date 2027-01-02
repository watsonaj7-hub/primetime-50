"use client";
import { useRef, useState } from "react";
import { Search } from "lucide-react";
import { matchingNames } from "@/lib/movement-match";
import { Button } from "./ui/button";

type Option = {name: string; detail?: string};
type Props<T extends Option> = {
  label: string;
  current?: string;
  items: readonly T[];
  disabled?: boolean;
  onChoose: (item: T) => void;
  onCreate?: (value: string) => string | undefined;
};

export function ExerciseSearch<T extends Option>({label, current, items, disabled, onChoose, onCreate}: Props<T>) {
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const searching = !!query.trim() && !disabled;
  const matches = searching ? matchingNames(items, query) : [];
  function reset() {
    setQuery("");
    setError("");
    input.current?.focus({preventScroll:true});
  }
  function create() {
    if (!onCreate || !searching) return;
    const message = onCreate(query);
    if (message) setError(message);
    else reset();
  }
  return <div role="group" aria-label={label + " search"} className="my-2 min-w-0" onKeyDown={e => {
    if (e.key === "Escape" && query) { e.preventDefault(); reset(); }
  }}>
    {current && <p className="mb-1 font-bold [overflow-wrap:anywhere]">{current}</p>}
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"/>
        <input ref={input} type="search" autoComplete="off" aria-label={label}
          className="min-h-12 w-full min-w-0 rounded-lg border bg-background pl-9 pr-2 text-base font-normal disabled:opacity-60"
          placeholder={onCreate ? "Search or type a name" : "Search exercises"}
          value={query} disabled={disabled} maxLength={onCreate ? 100 : 200}
          onChange={e => {setQuery(e.target.value);setError("");}}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "ArrowDown" || e.key === "Enter") {
              e.preventDefault();
              const first = results.current?.querySelector("button");
              if (e.key === "ArrowDown") first?.focus();
              else if (first) first.click();
              else create();
            }
          }} />
      </div>
      {onCreate && <Button type="button" disabled={!searching} onClick={create}>Add</Button>}
    </div>
    {error && <p role="alert" className="mt-1 text-sm">{error}</p>}
    {searching && <div key={query} ref={results} className="mt-1 max-h-[35dvh] divide-y overflow-y-auto overscroll-contain rounded-lg border bg-card">
      <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
        {matches.length ? matches.length + (matches.length === 1 ? " match" : " matches") :
          onCreate ? "No matches. Use Add to create this exercise." : "No matching exercises. Try another name."}
      </p>
      {matches.map((item, index) => <button key={index} type="button"
        className="block min-h-12 w-full px-3 py-2 text-left hover:bg-muted focus-visible:bg-muted [overflow-wrap:anywhere]"
        onKeyDown={e => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          const buttons = results.current?.querySelectorAll("button");
          if (index === 0 && e.key === "ArrowUp") input.current?.focus();
          else buttons?.[index + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
        }}
        onClick={() => { reset(); onChoose(item); }}>
        <span className="block font-semibold">{item.name}</span>
        {item.detail && <span className="block text-sm text-muted-foreground">{item.detail}</span>}
      </button>)}
    </div>}
  </div>;
}
