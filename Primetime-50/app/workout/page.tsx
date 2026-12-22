import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { WorkoutExperience } from "@/components/workout/workout-experience";
import { requireUser } from "@/lib/auth/require-user";

export default async function WorkoutPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { user } = await requireUser();
  const { id } = await searchParams;
  return <AppShell><Link className="mb-4 mr-3 inline-block rounded-lg bg-primary px-4 py-3 font-bold text-primary-foreground" href="/session">Log my own session</Link><Link className="mb-4 inline-block rounded-lg bg-primary px-4 py-3 font-bold text-primary-foreground" href="/builder">Build a week</Link><WorkoutExperience key={`${user.id}:${id ?? "selection"}`} userId={user.id} /></AppShell>;
}
