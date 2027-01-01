import { decodeHistory } from "@/lib/history/records";
import { it, expect, vi, beforeEach } from "vitest";
import { historyRecord, personalRecord } from "./history-fixture";
import { bestLoads, personalSchema, sameEntries } from "@/lib/session";
import { checkpointSession, storeSession } from "@/app/session/actions";
const fixture = vi.hoisted(() => ({
  calls: [] as string[],
  revision: 0,
  completed: false,
  fail: false,
  sets: [] as unknown[],
}));
vi.mock("@/lib/auth/require-user", () => ({
  requireUser: async () => ({
    user: { id: "A" },
    supabase: {
      from: () => {
        const q = {
          select: () => q,
          eq: () => q,
          single: async () => ({
            data: { ...fixture, exercise_set_logs: fixture.sets },
          }),
        };
        return q;
      },
      rpc: async (
        name: string,
        { payload }: { payload: { sets: unknown[] } },
      ) => {
        fixture.calls.push(name);
        if (name === "save_workout_record") {
          fixture.sets = payload.sets;
          fixture.revision++;
          if (fixture.fail) return { error: {} };
        }
        if (name === "complete_workout_record") fixture.completed = true;
        return {};
      },
    },
  }),
}));
const record = personalRecord();
const input = {
  id: record.id,
  timezone: "UTC",
  sets: record.exercise_set_logs,
};
beforeEach(() => {
  Object.assign(fixture, {
    calls: [],
    revision: 0,
    completed: false,
    fail: false,
    sets: [],
  });
});
it("keeps personal and reviewed bests separate, including ties and missing values", () => {
  const other = personalRecord(2);
  other.exercise_set_logs[0].weight = 40;
  expect(bestLoads([record, other, historyRecord(3)])).toMatchObject([
    { kg: 40 },
    { kg: 13.5 },
  ]);
  other.completed = false;
  expect(bestLoads([other])).toEqual([]);
});
it("allows omitted effort but requires load and consistent set identities", () => {
  expect(
    personalSchema.safeParse({
      ...input,
      sets: [{ ...input.sets[0], rpe: null }],
    }).success,
  ).toBe(true);
  expect(
    personalSchema.safeParse({
      ...input, sets: [{ ...input.sets[0], weight: null }],
    }).success,
  ).toBe(false);
  expect(sameEntries(input.sets, [...input.sets].reverse())).toBe(true);
  expect(
    sameEntries(
      input.sets,
      input.sets.map((s) => ({ ...s, weight: 10 })),
    ),
  ).toBe(false);
});
it("refuses a changed owner before starting", async () => {
  expect(await storeSession("B", input)).toBe(false);
  expect(fixture.calls).toEqual([]);
});
it("reconciles a lost save response and never completes twice", async () => {
  fixture.fail = true;
  expect(await storeSession("A", input)).toBe(false);
  expect(await storeSession("A", input)).toBe(true);
  expect(await storeSession("A", input)).toBe(true);
  expect(fixture.calls.filter((n) => n === "save_workout_record")).toHaveLength(
    1,
  );
  expect(
    fixture.calls.filter((n) => n === "complete_workout_record"),
  ).toHaveLength(1);
});

it("checks each draft revision before completion and reconciles lost replies", async () => {
  const partial = { ...input, sets: [input.sets[1]] };
  expect(await checkpointSession("B", partial, 0)).toBe(false);
  expect(await checkpointSession("A", partial, -1)).toBe(false);
  expect(fixture.calls).toEqual([]);
  fixture.fail = true;
  expect(await checkpointSession("A", partial, 0)).toBe(false);
  fixture.fail = false;
  expect(await checkpointSession("A", partial, 0)).toBe(true);
  expect(fixture.revision).toBe(1);
  expect(await checkpointSession("A", input, 0)).toBe(false);
  expect(
    await checkpointSession("A", { ...input, sets: [input.sets[0]] }, 1),
  ).toBe(false);
  expect(await checkpointSession("A", input, 1)).toBe(true);
  expect(fixture.completed).toBe(false);
  expect(fixture.revision).toBe(2);
  const corrected = {
    ...input,
    sets: input.sets.map((s) => ({ ...s, weight: 20 })),
  };
  expect(await checkpointSession("A", corrected, 2)).toBe(true);
  expect(await storeSession("A", corrected)).toBe(true);
  expect(await checkpointSession("A", input, 3)).toBe(false);
  expect(fixture.completed).toBe(true);
});
it("accepts new and historical personal sets but keeps reviewed completion requirements", () => {
  const current = personalRecord(1);
  current.exercise_set_logs[0].rpe = null;
  expect(decodeHistory({ workouts: [current, personalRecord(2)] })).toHaveLength(2);
  const reviewed = historyRecord(3);
  reviewed.exercise_set_logs[0].rpe = null;
  expect(() => decodeHistory({ workouts: [reviewed] })).toThrow();
});
