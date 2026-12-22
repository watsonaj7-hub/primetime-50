import { z } from "zod";
import { recordedSetSchema } from "@/lib/validation/workout";
import type { HistoryRecord } from "@/lib/history/records";

export type Entry = z.infer<typeof recordedSetSchema>;
export const personalSchema = z
  .object({
    id: z.string().uuid(),
    timezone: z.string().min(1).max(100),
    sets: z
      .array(
        recordedSetSchema.refine(
          (s) => s.reps !== null && s.weight !== null && s.rpe !== null,
        ),
      )
      .min(1)
      .max(100),
  })
  .strict();
export type Session = z.infer<typeof personalSchema>;

export function sameEntries(a: Entry[], b: Entry[]) {
  return (
    a.length === b.length &&
    a.every((x) =>
      b.some(
        (y) =>
          x.id === y.id &&
          x.exercise_key === y.exercise_key &&
          x.exercise_name === y.exercise_name &&
          x.set_number === y.set_number &&
          x.reps === y.reps &&
          x.weight === y.weight &&
          x.rpe === y.rpe,
      ),
    )
  );
}
export function bestLoads(records: HistoryRecord[]) {
  const groups = new Map<
    string,
    {
      id: string;
      name: string;
      kg: number;
      reps: number;
      mode: string;
      version: string | null;
    }
  >();
  for (const r of records) {
    if (!r.completed) continue;
    for (const s of r.exercise_set_logs) {
      if (!s.reps || s.weight === null) continue;
      if (
        r.record_mode === "reviewed" &&
        !r.prescription_snapshot.prescription.exercises.some(
          (ex) =>
            ex.exercise_key === s.exercise_key && ex.duration_seconds === null,
        )
      )
        continue;
      const key = JSON.stringify([
        r.record_mode,
        r.catalogue_version_id,
        r.record_mode === "reviewed" ? s.exercise_key : null,
        s.exercise_name,
        s.reps,
      ]);
      if ((groups.get(key)?.kg ?? -1) < s.weight)
        groups.set(key, {
          id: r.id,
          name: s.exercise_name,
          kg: s.weight,
          reps: s.reps,
          mode: r.record_mode,
          version: r.catalogue_version_id,
        });
    }
  }
  return Array.from(groups.values()).sort(
    (a, b) => a.name.localeCompare(b.name) || a.reps - b.reps,
  );
}
