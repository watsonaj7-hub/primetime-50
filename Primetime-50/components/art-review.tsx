"use client";
import { useState } from "react";
import Image from "next/image";
const source =
  "https://raw.githubusercontent.com/hitmanrepo/open-exercise-illustrations/2786aefa4b36a08faeca8114e0d1eb0af3ef6732/";
const entries = [
  {
    name: "Dumbbell Shoulder Press",
    frames: [
      ["start", "images/dumbbell-shoulder-press/start.webp"],
      ["end", "images/dumbbell-shoulder-press/end.webp"],
    ],
  },
  {
    name: "Seated Leg Curl",
    frames: [
      ["start", "images/seated-leg-curl/start.webp"],
      ["end", "images/seated-leg-curl/end.webp"],
    ],
  },
  {
    name: "Leg Press",
    frames: [
      ["start", "images/leg-press/start.webp"],
      ["end", "images/leg-press/end.webp"],
    ],
  },
  {
    name: "Barbell Curl",
    frames: [
      ["start", "images/barbell-curl/start.webp"],
      ["end", "images/barbell-curl/end.webp"],
    ],
  },
  {
    name: "Barbell Glute Bridge",
    frames: [
      ["start", "images/barbell-glute-bridge/start.webp"],
      ["end", "images/barbell-glute-bridge/end.webp"],
    ],
  },
  {
    name: "Chin-Up",
    frames: [
      ["start", "images/chin-up/start.webp"],
      ["end", "images/chin-up/end.webp"],
    ],
  },
  {
    name: "Incline Dumbbell Press",
    frames: [
      ["start", "images/incline-dumbbell-press/start.webp"],
      ["end", "images/incline-dumbbell-press/end.webp"],
    ],
  },
  {
    name: "Seated Calf Raise",
    frames: [
      ["start", "images/seated-calf-raise/start.webp"],
      ["end", "images/seated-calf-raise/end.webp"],
    ],
  },
  {
    name: "Good Morning",
    frames: [
      ["start", "images/good-morning/start.webp"],
      ["end", "images/good-morning/end.webp"],
    ],
  },
  {
    name: "Inverted Row",
    frames: [
      ["start", "images/inverted-row/start.webp"],
      ["end", "images/inverted-row/end.webp"],
    ],
  },
  {
    name: "Barbell Lunge",
    frames: [
      ["start", "images/barbell-lunge/start.webp"],
      ["end", "images/barbell-lunge/end.webp"],
    ],
  },
  {
    name: "Goblet Squat",
    frames: [
      ["start", "images/goblet-squat/start.webp"],
      ["end", "images/goblet-squat/end.webp"],
    ],
  },
  {
    name: "Farmer's Walk",
    frames: [
      ["start", "images/farmers-walk/start.webp"],
      ["end", "images/farmers-walk/end.webp"],
    ],
  },
  {
    name: "Pallof Press",
    frames: [
      ["start", "images/pallof-press/start.webp"],
      ["end", "images/pallof-press/end.webp"],
    ],
  },
  { name: "Plank", frames: [["hold", "images/plank/hold.webp"]] },
  {
    name: "Kettlebell Windmill",
    frames: [
      ["start", "images/kettlebell-windmill/start.webp"],
      ["end", "images/kettlebell-windmill/end.webp"],
    ],
  },
  {
    name: "Medicine Ball Chest Pass",
    frames: [
      ["start", "images/medicine-ball-chest-pass/start.webp"],
      ["mid", "images/medicine-ball-chest-pass/mid.webp"],
      ["end", "images/medicine-ball-chest-pass/end.webp"],
    ],
  },
  {
    name: "Shadow Boxing",
    frames: [
      ["start", "images/shadow-boxing/start.webp"],
      ["end", "images/shadow-boxing/end.webp"],
    ],
  },
  {
    name: "High Knees",
    frames: [
      ["start", "images/high-knees/start.webp"],
      ["end", "images/high-knees/end.webp"],
    ],
  },
];
export function ArtReview() {
  const [index, setIndex] = useState(0);
  const [frame, setFrame] = useState(0);
  const [failed, setFailed] = useState(false);
  const item = entries[index];
  const [label, file] = item.frames[frame];
  return (
    <section className="mt-5 space-y-3 rounded-xl border bg-card p-4">
      <h2 className="text-xl font-bold">
        Illustration review · {entries.length} matches
      </h2>
      <p>
        AI-generated drafts for review only. Check alignment, equipment and
        movement before publication.{" "}
        <a
          className="underline"
          href="https://github.com/hitmanrepo/open-exercise-illustrations"
        >
          Open Exercise Illustrations · CC0
        </a>
      </p>
      <label className="block">
        Movement
        <select
          className="block w-full rounded-lg border p-3"
          value={index}
          onChange={(e) => {
            setIndex(Number(e.target.value));
            setFrame(0);
            setFailed(false);
          }}
        >
          {entries.map((m, i) => (
            <option key={m.name} value={i}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        {item.frames.map(([title], i) => (
          <button
            className="rounded-lg border px-4 py-3 capitalize aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            key={title}
            aria-pressed={frame === i}
            onClick={() => {
              setFrame(i);
              setFailed(false);
            }}
          >
            {title}
          </button>
        ))}
      </div>
      {failed ? (
        <p>
          Image unavailable.{" "}
          <a className="underline" href={source + file}>
            Check source frame
          </a>
        </p>
      ) : (
        <Image
          key={file}
          unoptimized
          width={600}
          height={600}
          src={source + file}
          referrerPolicy="no-referrer"
          className="max-h-96 w-full object-contain"
          alt={item.name + " · " + label}
          onError={() => setFailed(true)}
        />
      )}
    </section>
  );
}
