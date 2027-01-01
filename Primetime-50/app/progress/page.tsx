import { AppShell } from "@/components/app-shell";
import { HistoryExperience } from "@/components/history/history-experience";

export default async function ProgressPage({searchParams}:{
  searchParams?:Promise<{id?:string}>;
}) {
  const params = await searchParams;
  return <AppShell>
    <h1 className="mb-6 text-3xl font-bold">Progress</h1>
    <HistoryExperience key={params?.id ?? "overview"}/>
  </AppShell>;
}
