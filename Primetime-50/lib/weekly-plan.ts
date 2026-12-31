import moves from "./movements.json";

export const modes = ["Strength", "Functional", "HIIT", "Hybrid"] as const;
export type Mode = (typeof modes)[number];
export type Style = Exclude<Mode, "Hybrid">;
export const levels = ["beginner", "intermediate", "expert"] as const;
export type Level = (typeof levels)[number];
export const focuses = ["Balanced", "Strength", "Functional", "HIIT"] as const;
export type Focus = (typeof focuses)[number];
export type Preferences = {
  level?: Level;
  focus?: Focus;
  schedule?: string[];
  exclude?: string[];
  mode: Mode;
  minutes: number;
  days: number;
  gear: string[];
};
type Movement = (typeof moves)[number];
export type Slot = { style: Style; move: Movement; minutes: number };
export const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const labels: Record<string, string> = {
  bodyweight: "Bodyweight",
  dumbbell: "Dumbbells",
  dumbbells: "Dumbbells",
  barbell: "Barbell",
  cable: "Cable machine",
  cable_machine: "Cable machine",
  machines: "Strength machines",
  machine: "Strength machines",
  kettlebells: "Kettlebells",
  kettlebell: "Kettlebells",
  step: "Step",
  bench: "Bench",
  sled: "Sled",
  box: "Box",
  bike: "Bike",
  treadmill: "Treadmill",
  "medicine ball": "Medicine ball",
  Bar: "Low bar",
};
export function requirements(m: Movement): string[] {
  if (["Fan_Bike", "Bicycling_Stationary", "Recumbent_Bike"].includes(m.id))
    return ["Bike"];
  if (m.id === "Rowing_Stationary") return ["Rower"];
  if (m.id === "Running_Treadmill") return ["Treadmill"];
  if (m.id === "Elliptical_Trainer" || m.id === "Stairmaster") return [m.name];
  const items = [labels[m.equipment] ?? m.equipment];
  if (m.id.includes("Step_Ups")) items.push("Step");
  if (
    /Bench_Press|Hip_Thrust|Incline|One-Arm_Dumbbell_Row/.test(m.id) &&
    m.equipment !== "machine"
  )
    items.push("Bench");
  if (/^(Front_Barbell_Squat|Barbell_Squat|Good_Morning)$/.test(m.id))
    items.push("Rack");
  if (m.id.includes("Harness")) items.push("Harness");
  return items;
}
export const options = [
  ...new Set([
    "Bodyweight",
    "Dumbbells",
    "Kettlebells",
    "Barbell",
    "Bench",
    "Rack",
    "Bike",
    "Rower",
    ...moves.flatMap(requirements),
  ]),
];
export function profileGear(raw: string[]) {
  return options.filter((item) => raw.some((key) => labels[key] === item));
}
export function spacedDays(count: number) {
  return Array.from(
    { length: count },
    (_, i) => weekdays[Math.floor((i * 7) / count)],
  );
}
export function eligible(
  gear: string[],
  level: Level = "expert",
  exclude: string[] = [],
) {
  return moves.filter(
    (m) =>
      !exclude.includes(m.id) &&
      levels.slice(0, levels.indexOf(level) + 1).some((l) => l === m.level) &&
      requirements(m).every((item) => gear.includes(item)),
  );
}

// Allocate distinct movements to each style before filling any extra slots.
// A flexible candidate must not consume another style's only match.
export function buildWeek(p: Preferences, variant = 0) {
  if (
    !Number.isInteger(p.minutes) ||
    p.minutes < 10 ||
    p.minutes > 120 ||
    !Number.isInteger(p.days) ||
    p.days < 1 ||
    p.days > 7 ||
    !modes.includes(p.mode)
  )
    throw Error("Choose 10–120 whole minutes and 1–7 days.");
  const schedule = p.schedule ?? spacedDays(p.days);
  const selectedDays = weekdays.filter((d) => schedule.includes(d));
  if (schedule.length !== p.days || selectedDays.length !== p.days)
    throw Error("Choose exactly " + p.days + " different training days.");
  const pool = eligible(p.gear, p.level, p.exclude);
  const styles: Style[] =
    p.mode === "Hybrid" ? ["Strength", "Functional", "HIIT"] : [p.mode];
  const focus = p.mode === "Hybrid" ? (p.focus ?? "Balanced") : "Balanced";
  if (focus !== "Balanced")
    styles.sort((a, b) => Number(b === focus) - Number(a === focus));
  const missing = styles.filter((s) => !pool.some((m) => m.styles.includes(s)));
  if (missing.length)
    throw Error(
      "No " +
        missing.join(" or ") +
        " matches. Check your filters, equipment or training style.",
    );
  const uses = new Map<string, number>();
  return Array.from({ length: p.days }, (_, day) => {
    const offset = day % pool.length;
    const ordered = pool.slice(offset).concat(pool.slice(0, offset));
    ordered.sort((a, b) => (uses.get(a.id) ?? 0) - (uses.get(b.id) ?? 0));
    const chosen: Movement[] = [];
    function assign(i: number): boolean {
      if (i === styles.length) return true;
      const candidates = pool.filter(
        (m) => m.styles.includes(styles[i]) && !chosen.includes(m),
      );
      const start = (variant + day) % (candidates.length || 1);
      const rotated = candidates
        .slice(start)
        .concat(candidates.slice(0, start));
      rotated.sort((a, b) => (uses.get(a.id) ?? 0) - (uses.get(b.id) ?? 0));
      for (const m of rotated) {
        chosen.push(m);
        if (assign(i + 1)) return true;
        chosen.pop();
      }
      return false;
    }
    if (!assign(0))
      throw Error(
        "Hybrid needs three distinct movements. Add equipment or choose one style.",
      );
    const count = Math.min(
      8,
      Math.max(styles.length, Math.ceil(p.minutes / 10)),
    );
    const tags = styles.slice();
    while (chosen.length < count) {
      const candidates = ordered.filter((m) => !chosen.includes(m));
      const tag = styles
        .map((_, i) => styles[(i + chosen.length) % styles.length])
        .find((s) => candidates.some((m) => m.styles.includes(s)));
      if (!tag) break;
      const matches = candidates.filter((m) => m.styles.includes(tag));
      const fresh = matches.find(
        (m) => !chosen.some((c) => c.muscles[0] === m.muscles[0]),
      );
      chosen.push(fresh ?? matches[0]);
      tags.push(tag);
    }
    // Split the time budget by style first so a style with more
    // equipment options cannot crowd out the selected focus.
    const weights = styles.map((tag) => (tag === focus ? 2 : 1));
    const total = weights.reduce<number>((sum, w) => sum + w, 0);
    const amounts = weights.map((w) => (p.minutes * w) / total);
    const budgets = amounts.map(Math.floor);
    const order = amounts
      .map((n, i) => ({ i, fraction: n - Math.floor(n) }))
      .sort((a, b) => b.fraction - a.fraction);
    for (const { i } of order.slice(
      0,
      p.minutes - budgets.reduce((a, b) => a + b, 0),
    ))
      budgets[i]++;
    const blocks = tags.map((tag, i) => {
      const budget = budgets[styles.indexOf(tag)];
      const count = tags.filter((t) => t === tag).length;
      const index = tags.slice(0, i).filter((t) => t === tag).length;
      return Math.floor(budget / count) + Number(index < budget % count);
    });
    const slots: Slot[] = chosen.map((move, i) => {
      uses.set(move.id, (uses.get(move.id) ?? 0) + 1);
      return {
        move,
        style: tags[i],
        minutes: blocks[i],
      };
    });
    return { day: selectedDays[day], slots };
  });
}
