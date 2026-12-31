import { beforeEach, expect, it, vi } from "vitest";
import { readNotes, saveNotes } from "@/app/session/notes";

const db = vi.hoisted(()=>({
  upsert: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("@/lib/auth/require-user",()=>({
  requireUser: async()=>({
    user:{id:"owner"},
    supabase:{ from:()=>({upsert:db.upsert}), rpc:db.rpc },
  }),
}));

const sample = {
  session:"78da4501-c310-417f-8df9-f1b507eb86d3",
  feeling:"Fresh" as const,
  text:"  First session  ",
  exercises:[{name:"Hammer Curls",text:"Adjust grip"},{name:"Plank",text:""}],
};
beforeEach(()=>vi.resetAllMocks());

it("saves each specific note only against its exercise, with one shared check-in",async()=>{
  db.upsert.mockResolvedValue({error:null});
  expect(await saveNotes("owner",sample)).toBe(true);
  expect(db.upsert).toHaveBeenCalledWith(sample.exercises.map(e=>({
    user_id:"owner",session_id:sample.session,exercise_name:e.name,feeling:"Fresh",
    session_note:"First session",exercise_note:e.text,
  })),{onConflict:"user_id,session_id,exercise_name"});
});
it("blocks changed accounts, missing exercises, oversize notes and blank check-ins",async()=>{
  expect(await saveNotes("other",sample)).toBe(false);
  expect(await readNotes("other")).toBeNull();
  expect(await saveNotes("owner",{...sample,exercises:[]})).toBe(false);
  expect(await saveNotes("owner",{...sample,text:"x".repeat(601)})).toBe(false);
  expect(await saveNotes("owner",{...sample,text:" ",feeling:"",exercises:[sample.exercises[1]]})).toBe(false);
  expect(db.upsert).not.toHaveBeenCalled();
  expect(db.rpc).not.toHaveBeenCalled();
});
it("allows exercise-only notes and reports failed writes and reads",async()=>{
  db.upsert.mockResolvedValueOnce({error:null}).mockResolvedValueOnce({error:{}});
  expect(await saveNotes("owner",{...sample,text:"",feeling:""})).toBe(true);
  expect(await saveNotes("owner",sample)).toBe(false);
  db.rpc.mockRejectedValueOnce(new Error("Offline"));
  expect(await readNotes("owner")).toBeNull();
});
