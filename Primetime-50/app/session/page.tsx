import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth/require-user";
import { PersonalSession } from "@/components/personal-session";
import { bestLoads } from "@/lib/session";
import { decodeHistory } from "@/lib/history/records";
import { readWorkouts } from "@/lib/services/workout";
export const dynamic = "force-dynamic";
export default async function SessionPage() {
  const identity = await requireUser().catch(() => null);
  const history = identity
    ? await readWorkouts(null, true)
        .then((workouts) =>
          bestLoads(decodeHistory({ workouts }))
            .filter((row) => row.mode === "personal")
            .map(({ name, reps, kg }) => ({ name, reps, kg })),
        )
        .catch(() => null)
    : null;
  return (
    <AppShell showOverview={false}>
      <PersonalSession
        key={identity?.user.id ?? "guest"}
        owner={identity?.user.id}
        history={history}
      />
    </AppShell>
  );
}
