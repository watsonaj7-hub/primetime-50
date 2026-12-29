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

export function sampleTarget({ style, move, minutes }: Slot) {
  if (style === "HIIT")
    return {
      count: Math.max(1, Math.min(6, minutes - 1)),
      work: 20,
      rest: 40,
      reps: 0,
      side: false,
    };
  const strength = style === "Strength";
  const count = Math.min(
    strength ? 3 : 2,
    Math.max(1, Math.floor(minutes / 2)),
  );
  const side = unilateral.test(move.id);
  const work = timed.has(move.id) ? 20 : 0;
  return {
    count,
    work,
    rest: strength ? 90 : 60,
    reps: work ? 0 : side ? 6 : 8,
    side,
  };
}

export function draftExample(slot: Slot) {
  const { count, work, rest, reps, side } = sampleTarget(slot);
  if (slot.style === "HIIT")
    return (
      count +
      (count === 1 ? " round" : " rounds") +
      " × " +
      work +
      " sec work + " +
      rest +
      " sec recovery"
    );
  const effort = work
    ? work + " sec"
    : reps + " reps" + (side ? " per side" : "");
  return (
    count +
    (count === 1 ? " set" : " sets") +
    " × " +
    effort +
    (count === 1 ? "" : " · " + rest + " sec rest between sets")
  );
}
