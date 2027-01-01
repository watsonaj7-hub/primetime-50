import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth/require-user";
import { PersonalSession } from "@/components/personal-session";
import { comparison } from "@/lib/session";
import { decodeHistory } from "@/lib/history/records";
import { readWorkouts } from "@/lib/services/workout";
export const dynamic = "force-dynamic";
export default async function SessionPage() {
  const identity = await requireUser().catch(() => null);
  const history = identity
    ? await readWorkouts(null, true)
        .then(workouts => comparison(decodeHistory({ workouts })))
        .catch(() => null)
    : null;
  return (
    <AppShell showOverview={false}>
      <PersonalSession
        key={identity?.user.id ?? "guest"}
        owner={identity?.user.id}
        history={history?.best??null} previous={history?.previous}
      />
    </AppShell>
  );
}
