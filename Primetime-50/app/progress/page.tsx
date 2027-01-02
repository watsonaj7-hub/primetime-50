import { Steps } from "@/components/steps";
import Link from "next/link";
import { Measurements } from "@/components/history/measurements";
import { AppShell } from "@/components/app-shell";
import { HistoryExperience } from "@/components/history/history-experience";

export default async function ProgressPage({
  searchParams,
}: {
  searchParams?: Promise<{ id?: string; view?: string }>;
}) {
  const params = await searchParams;
  const body = params?.view === "body" && !params.id;
  const steps = params?.view === "steps" && !params.id;
  const active = steps ? 2 : body ? 1 : 0;
  return (
    <AppShell>
      <h1 className="mb-6 text-3xl font-bold">Progress</h1>
      <nav aria-label="Progress sections" className="mb-5 flex gap-1 rounded-2xl bg-muted p-1">
        {["Workouts", "Body measurements", "Steps"].map((label, i) => (
          <Link
            key={label}
            href={i === 2 ? "/progress?view=steps" : i ? "/progress?view=body" : "/progress"}
            aria-current={active === i ? "page" : undefined}
            className={
              "flex min-h-12 flex-1 items-center justify-center rounded-xl px-2 text-center text-sm font-bold " +
              (active === i ? "bg-primary text-primary-foreground" : "")
            }
          >
            {label}
          </Link>
        ))}
      </nav>
      {steps ? <Steps /> : body ? <Measurements /> : <HistoryExperience key={params?.id ?? "overview"} />}
    </AppShell>
  );
}
