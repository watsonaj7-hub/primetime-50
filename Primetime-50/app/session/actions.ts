"use server";
import { requireUser } from "@/lib/auth/require-user";
import { personalSchema, sameEntries, type Session } from "@/lib/session";
import {
  recordedSetSchema,
  saveWorkoutSchema,
  startWorkoutSchema,
} from "@/lib/validation/workout";

// All calls use one authenticated client. On retry, never overwrite a different set list.
export async function storeSession(owner: string, input: Session) {
  return persist(owner, input, null);
}

export async function checkpointSession(
  owner: string,
  input: Session,
  revision: number,
) {
  if (!Number.isSafeInteger(revision) || revision < 0) return false;
  return persist(owner, input, revision);
}

async function persist(
  owner: string,
  input: Session,
  checkpoint: number | null,
) {
  try {
    const { user, supabase } = await requireUser();
    if (user.id !== owner) return false;
    const { id, timezone, sets } = personalSchema.parse(input);
    const start = startWorkoutSchema.parse({ id, mode: "personal", timezone });
    const save = saveWorkoutSchema.parse({
      id,
      expected_revision: checkpoint ?? 0,
      sets,
    });
    const { error } = await supabase.rpc("start_workout_record", {
      payload: start,
    });
    if (error) return false;
    async function read() {
      const { data, error } = await supabase
        .from("workout_logs")
        .select(
          "revision,completed,exercise_set_logs!set_log_owner(id,exercise_key,exercise_name,set_number,reps,weight,rpe)",
        )
        .eq("user_id", user.id)
        .eq("record_mode", "personal")
        .eq("id", id)
        .single();
      if (error || !data) throw Error("Missing session");
      return {
        ...data,
        exercise_set_logs: recordedSetSchema
          .array()
          .parse(data.exercise_set_logs),
      };
    }
    let row = await read();
    if (checkpoint !== null) {
      if (row.completed) return false;
      if (row.revision === checkpoint) {
        // The RPC upserts by stable set ID. Never drop a previously saved row.
        if (
          !row.exercise_set_logs.every((old) =>
            sets.some((s) => s.id === old.id),
          )
        )
          return false;
        const saved = await supabase.rpc("save_workout_record", {
          payload: save,
        });
        if (saved.error) return false;
        row = await read();
      }
      // Reconcile a successful write whose response was lost.
      return (
        !row.completed &&
        row.revision === checkpoint + 1 &&
        sameEntries(sets, row.exercise_set_logs)
      );
    }
    if (
      !row.completed &&
      row.revision === 0 &&
      row.exercise_set_logs.length === 0
    ) {
      const saved = await supabase.rpc("save_workout_record", {
        payload: save,
      });
      if (saved.error) return false;
      row = await read();
    }
    if (!sameEntries(sets, row.exercise_set_logs)) return false;
    if (!row.completed) {
      const result = await supabase.rpc("complete_workout_record", {
        payload: { id, expected_revision: row.revision },
      });
      if (result.error) return false;
      row = await read();
    }
    return row.completed && sameEntries(sets, row.exercise_set_logs);
  } catch {
    return false;
  }
}
