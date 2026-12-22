import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfig } from "@/lib/config/public";
import { UserMenu } from "@/components/auth/user-menu";
import { Navigation, ThemeToggle } from "@/components/navigation";

export async function AppShell({ children, showOverview = true }: { children: React.ReactNode; showOverview?: boolean }) {
  let authenticated = false;
  if (supabaseConfig()) {
    try { const client = await createClient(); authenticated = !!(await client.auth.getUser()).data.user; }
    catch { /* Public pages remain available. */ }
  }
  return <div className="min-h-screen pb-24 lg:pb-0">
    <header className="sticky top-0 z-30 border-b bg-background">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="brand" aria-label="PrimeFit 50+ home">
          <svg viewBox="0 0 44 34" width="38" aria-hidden><path fill="currentColor" d="M1 31 14 3h8L9 31zm12 0L26 3h17l-3.5 7H30l-2 4h9l-3.5 7H25l-4.5 10z"/></svg>
          <span>PrimeFit <b>50+</b></span>
        </Link>
        <Navigation signedIn={authenticated}/>
        <div className="flex items-center gap-2">
          <Link href="/library" className="hidden px-2 text-sm font-semibold sm:inline">Library</Link>
          <ThemeToggle/>
          {authenticated?<UserMenu/>:<Link className="rounded-full border px-4 py-2.5 text-sm font-bold" href="/login?next=/">Sign in</Link>}
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}
        {showOverview && <details className="mt-6 text-sm leading-6 text-muted-foreground">
          <summary className="cursor-pointer font-semibold">About tracking and exercise guidance</summary>
          <p>Nutrition logs use your entered meals, protein and water, without personalised targets. Saving requires configured account services.</p>
          <p>General chat is unavailable; public exercise guidance is withheld pending review.</p>
          <p>History uses saved workout records; habit and body measurement analytics are unavailable.</p>
          <p>Reviewed workouts require supported saved information and approved content.</p>
        </details>}
      </main>
  </div>;
}
