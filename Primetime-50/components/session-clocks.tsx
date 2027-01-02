"use client";
import { useEffect, useState } from "react";
export function clock(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export function Clocks({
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

