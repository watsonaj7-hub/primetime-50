import type { Slot } from "./weekly-plan";

// Illustrative layouts for review only. Never used to populate training records.
const timed = new Set([
  "Plank",
  "Farmers_Walk",
  "Rickshaw_Carry",
  "Bear_Crawl_Sled_Drags",
  "Sled_Drag_-_Harness",
  "Sled_Push",
  "Battling_Ropes",
  "Spider_Crawl",
]);
const unilateral =
  /One-Arm|Single_Leg|One-Legged|Lunge|Step_Up|Step-up|Split_Squat|Windmill|Pallof|Wood_Chop|Side_Plank|Renegade|Full_Twist/;

export function draftExample({ style, move, minutes }: Slot) {
  if (style === "HIIT") {
    const rounds = Math.min(6, minutes - 1);
    return (
      rounds +
      (rounds === 1 ? " round" : " rounds") +
      " × 20 sec work + 40 sec recovery"
    );
  }
  const strength = style === "Strength";
  const sets = Math.min(strength ? 3 : 2, Math.max(1, Math.floor(minutes / 2)));
  const effort = timed.has(move.id)
    ? "20 sec"
    : unilateral.test(move.id)
      ? "6 reps per side"
      : "8 reps";
  const rest =
    sets === 1
      ? ""
      : strength
        ? " · 90 sec rest between sets"
        : " · 60 sec rest between sets";
  return sets + (sets === 1 ? " set" : " sets") + " × " + effort + rest;
}
