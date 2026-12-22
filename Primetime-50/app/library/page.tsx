import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { MovementBrowser } from "@/components/movement-browser";

export default function LibraryPage() {
  return <AppShell showOverview={false}>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold">Exercise library</h1>
        <p>Explore traditional strength, functional movements and HIIT options.</p>
      </div>
      <div className="flex flex-wrap gap-2"><Button asChild><Link href="/builder">Build a week</Link></Button><Button variant="outline" asChild><Link href="/workout">View reviewed workouts</Link></Button></div>
    </div>
    <aside className="mb-5 border-l-4 border-primary pl-3 text-sm">
      <h2 className="font-bold">Exercise guidance is withheld pending review</h2>
      <p>Browse only until Austin completes the review.</p>
    </aside>
    <Link className="mb-4 inline-block font-semibold text-primary underline" href="/session">Log my own session</Link>
    <MovementBrowser />
  </AppShell>;
}
