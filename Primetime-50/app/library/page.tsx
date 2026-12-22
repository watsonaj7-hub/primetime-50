import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { MovementBrowser } from "@/components/movement-browser";

export default function LibraryPage() {
  return <AppShell>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold">Exercise library</h1>
        <p>Explore traditional strength, functional movements and HIIT options.</p>
      </div>
      <Button asChild><Link href="/workout">View reviewed workouts</Link></Button>
    </div>
    <aside className="mb-5 border-l-4 border-primary pl-3 text-sm">
      <h2 className="font-bold">Exercise guidance is withheld pending review</h2>
      <p>Austin’s review is pending. These listings are for browsing. Only approved workouts can be started.</p>
    </aside>
    <MovementBrowser />
  </AppShell>;
}
