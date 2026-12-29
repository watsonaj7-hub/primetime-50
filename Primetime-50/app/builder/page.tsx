import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { WeeklyBuilder } from "@/components/weekly-builder";
import { readProfile } from "@/lib/services/profile";
import { readWorkouts } from "@/lib/services/workout";
import { decodeHistory } from "@/lib/history/records";
import { fromProfile, recentMovementIds } from "@/lib/plan-preferences";
import { supabaseConfig } from "@/lib/config/public";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function preferences() {
  if (!supabaseConfig()) return null;
  const client = await createClient();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") throw error;
  if (!user) return null;
  const profile = await readProfile();
  if (!profile) return "incomplete";
  const defaults = fromProfile(profile);
  if (!defaults) return "limited";
  const recent = await readWorkouts(null, true)
    .then((workouts) => recentMovementIds(decodeHistory({ workouts })))
    .catch(() => null);
  return { defaults, recent, owner: user.id };
}

export default async function BuilderPage() {
  const setup = await preferences().catch(() => "error" as const);
  if (typeof setup === "string")
    return (
      <AppShell showOverview={false}>
        <section className="panel mx-auto max-w-xl">
          <h1 className="text-3xl font-bold">Workout builder</h1>
          <p>
            {setup === "limited"
              ? "Your health information needs review before we can match movements. The draft builder cannot assess exercise restrictions."
              : setup === "incomplete"
                ? "Complete your profile to build a personalised week."
                : "We couldn’t load your preferences. Refresh to try again."}
          </p>
          {setup !== "error" && (
            <Link
              className="start"
              href={setup === "limited" ? "/workout" : "/onboarding"}
            >
              {setup === "limited"
                ? "View reviewed workouts"
                : "Complete profile"}
            </Link>
          )}
          <Link className="underline" href="/settings">
            Profile settings
          </Link>
        </section>
      </AppShell>
    );
  return (
    <AppShell showOverview={false}>
      <WeeklyBuilder
        showExamples={
          process.env.VERCEL_ENV === "preview" ||
          (!process.env.VERCEL && process.env.BUILDER_EXAMPLES === "1")
        }
        key={JSON.stringify(setup)}
        defaults={setup?.defaults ?? null}
        owner={setup?.owner}
        recent={setup?.recent ?? null}
      />
    </AppShell>
  );
}
