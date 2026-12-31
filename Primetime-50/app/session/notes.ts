"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";

const note = z.string().trim().max(600);
const schema = z.object({
  session: z.string().uuid(),
  feeling: z.enum(["", "Fresh", "Tired", "Exhausted"]),
  text: note,
  exercises: z.array(z.object({ name: z.string().trim().min(1).max(200), text: note })).min(1).max(100),
});

export async function saveNotes(owner: string, value: z.infer<typeof schema>) {
  try {
    const { user, supabase } = await requireUser();
    const input = schema.parse(value);
    if (owner !== user.id || !(input.feeling || input.text || input.exercises.some(e => e.text))) return false;
    const rows = input.exercises.map(e => ({
      user_id: user.id, session_id: input.session, exercise_name: e.name,
      feeling: input.feeling, session_note: input.text, exercise_note: e.text,
    }));
    const { error } = await supabase.from("recovery_notes").upsert(rows, {
      onConflict: "user_id,session_id,exercise_name",
    });
    return !error;
  } catch { return false; }
}

export async function readNotes(owner: string, session?: string) {
  try {
    const { user, supabase } = await requireUser();
    if (owner !== user.id) return null;
    const { data, error } = session
      ? await supabase.from("recovery_notes")
          .select("exercise_name,feeling,session_note,exercise_note,created_at")
          .eq("user_id", user.id).eq("session_id", z.string().uuid().parse(session))
      : await supabase.rpc("latest_recovery_notes", {});
    return error ? null : data;
  } catch { return null; }
}
