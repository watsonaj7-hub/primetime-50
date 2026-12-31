import type { SavedProfile } from "./validation/profile";
import {
  buildWeek,
  eligible,
  profileGear,
  type Mode,
  type Focus,
  type Level,
} from "./weekly-plan";
import moves from "./movements.json";

export type PlanDefaults = {
  mode: Mode;
  focus: Focus;
  level: Level;
  gear: string[];
  days: number;
  minutes: number;
  goal: string;
  location: string;
  experience: string;
};

export function fromProfile(p: SavedProfile): PlanDefaults | null {
  // The library has no reviewed restriction-to-movement mapping.
  if (
    p.health_status !== "none_reported" ||
    p.health_restrictions.length ||
    p.health_notes.trim()
  )
    return null;
  const gear = profileGear(p.equipment);
  const level: Level =
    p.fitness_level === "consistent" ? "intermediate" : "beginner";
  const focus: Focus =
    p.primary_goal === "strength" || p.primary_goal === "muscle_gain"
      ? "Strength"
      : p.primary_goal === "mobility"
        ? "Functional"
        : "Balanced";
  const minutes = p.preferred_session_minutes;
  const days = p.training_days_per_week;
  let mode: Mode = "Hybrid";
  try {
    buildWeek({ mode, minutes, days: 1, gear, level, focus });
  } catch {
    // Don't add equipment or allow harder movements just to make Hybrid fit.
    const pool = eligible(gear, level);
    const order: Mode[] =
      focus === "Functional"
        ? ["Functional", "Strength", "HIIT"]
        : ["Strength", "Functional", "HIIT"];
    mode =
      order.find((style) => pool.some((m) => m.styles.includes(style))) ??
      "Hybrid";
  }
  return {
    mode,
    focus,
    level,
    gear,
    minutes,
    days,
    goal: p.primary_goal.replaceAll("_", " "),
    location:
      p.training_location === "both" ? "home and gym" : p.training_location,
    experience: p.fitness_level,
  };
}

export function recentMovementIds(
  sessions: { exercise_set_logs: { exercise_name: string }[] }[],
) {
  const names = new Set(
    sessions
      .slice(0, 3)
      .flatMap((s) =>
        s.exercise_set_logs.map((e) => e.exercise_name.trim().toLowerCase()),
      ),
  );
  return moves.filter((m) => names.has(m.name.toLowerCase())).map((m) => m.id);
}
