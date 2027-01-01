import { expect, it, vi } from "vitest";
import { personalRecord, historyRecord } from "./history-fixture";
import { comparison } from "@/lib/session";
import { prepareLog } from "@/app/builder/actions";
const state = vi.hoisted(() => ({
  allowed: true,
  discomfort: false,
  read: vi.fn(async () => []),
}));
vi.mock("@/lib/services/workout", () => ({ readWorkouts: state.read }));
vi.mock("@/lib/services/profile", () => ({
  readProfile: async () =>
    state.allowed
      ? {
          health_status: "none_reported",
          primary_goal: "strength",
          training_location: "home",
          fitness_level: "consistent",
          health_restrictions: [],
          health_notes: "",
          equipment: ["bodyweight"],
          training_days_per_week: 3,
          preferred_session_minutes: 30,
        }
      : null,
}));
vi.mock("@/lib/auth/require-user", () => ({
  requireUser: async () => ({
    user: { id: "A" },
    supabase: {
      from: () => ({
        select: () => ({
          match: () => ({
            maybeSingle: async () => ({
              data: {
                sleep: "Good",
                energy: "High",
                soreness: "None",
                discomfort: state.discomfort,
              },
            }),
          }),
        }),
      }),
    },
  }),
}));

it("compares only the latest personal occurrence, independently of prior best", () => {
  const latest = personalRecord(2),
    older = personalRecord(1);
  latest.exercise_set_logs = latest.exercise_set_logs.slice(0, 1);
  const first = latest.exercise_set_logs[0];
  first.weight = 5;
  const data = comparison([historyRecord(3, 80), latest, older]);
  expect(data.previous[first.exercise_name]).toEqual([
    { number: 1, reps: 8, kg: 5, effort: 7, date: expect.any(String) },
  ]);
  expect(data.best[0].kg).toBeGreaterThan(5);
});
it("checks account, profile and discomfort before loading a day", async () => {
  const open = () => prepareLog("A", "2026-12-29");
  await expect(prepareLog("B", "2026-12-29")).rejects.toThrow();
  state.allowed = false;
  expect(await open()).toHaveProperty("error");
  state.allowed = true;
  state.discomfort = true;
  expect(await open()).toHaveProperty("error");
  expect(state.read).not.toHaveBeenCalled();
  state.discomfort = false;
  expect(await open()).toEqual({ history: { previous: {}, best: [] } });
});
