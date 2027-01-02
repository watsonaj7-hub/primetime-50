"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Footprints, ArrowUpRight, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { createClient } from "@/lib/supabase/browser";
import { dayKey } from "@/lib/dashboard";
import { total, week, stepDate, parseCount } from "@/lib/steps";
import { shiftDate } from "@/lib/nutrition/food";
import { Trackers } from "./step-trackers";

const fmt = (n: number) => n.toLocaleString("en-AU");
const label = (d: string) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-AU", { timeZone: "UTC", day: "numeric", month: "short" });
async function load(owner: string, date: string, compact: boolean) {
  const db = createClient(),
    days = week(date, [], null).days;
  const [rows, target, device] = await Promise.all([
    db
      .from("step_days")
      .select("day,manual,tracked,source,received_at")
      .eq("user_id", owner)
      .gte("day", compact ? date : days[0].date)
      .lte("day", compact ? date : days[6].date),
    db.from("step_goals").select("goal").eq("user_id", owner).maybeSingle(),
    compact
      ? null
      : db.from("step_links").select("provider,zone,expires_at,last_sync").eq("user_id", owner).maybeSingle(),
  ]);
  if (rows.error || target.error || device?.error) throw Error();
  return { owner, date, rows: rows.data, goal: target.data?.goal ?? null, link: device?.data ?? null };
}
type Snapshot = Awaited<ReturnType<typeof load>>;
export function Steps({ owner, compact = false }: { owner?: string; compact?: boolean }) {
  const [member, setMember] = useState<string>(),
    [error, setError] = useState("");
  const [today, setToday] = useState("");
  useEffect(() => {
    const db = createClient();
    let live = true,
      uid = owner;
    const tick = () => setToday(dayKey(new Date()));
    tick();
    const timer = setInterval(tick, 60000);
    function reset() {
      live = false;
      setMember(undefined);
      setError("Account changed. Reload to see your steps.");
    }
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (uid && session?.user.id !== uid)) {
        reset();
        return;
      }
      if (live && session) {
        uid = session.user.id;
        setMember(uid);
      } else if (live && event === "INITIAL_SESSION") reset();
    });
    return () => {
      live = false;
      subscription.unsubscribe();
      clearInterval(timer);
    };
  }, [owner]);
  if (!member || !today)
    return (
      <section className="panel">
        <h2>
          <Footprints />
          Daily steps
        </h2>
        <p role="status">{error || "Loading steps…"}</p>
      </section>
    );
  return <StepPanel key={member + today} owner={member} today={today} compact={compact} />;
}
function StepPanel({ owner, today, compact }: { owner: string; today: string; compact: boolean }) {
  const [chosen, choose] = useState(""),
    [snapshot, set] = useState<Snapshot>(),
    [busy, lock] = useState(false);
  const [error, fail] = useState(""),
    [readError, failRead] = useState(""),
    [message, note] = useState(""),
    [edit, form] = useState<"goal" | "count" | null>(null);
  const [revision, reload] = useState(0);
  const date = chosen || today;
  const data = snapshot?.date === date ? snapshot : undefined;
  const row = data?.rows.find((r) => r.day === date),
    value = total(row),
    goal = data?.goal ?? null;
  const pct = goal && value != null ? Math.min(100, (100 * value) / goal) : 0;
  const stats = week(date, data?.rows ?? [], goal);
  const peak = Math.max(goal ?? 1, ...stats.days.map((d) => d.value ?? 0));
  useEffect(() => {
    let serial = 0;
    async function refresh() {
      const id = ++serial;
      try {
        const current = await load(owner, date, compact);
        if (serial === id) {
          set(current);
          failRead("");
        }
      } catch {
        if (serial === id) failRead("Could not refresh steps. Please retry.");
      }
    }
    if (!busy) void refresh();
    const focus = () => {
      if (!busy && !edit && document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", focus);
    const timer = setInterval(focus, 60000);
    return () => {
      serial++;
      window.removeEventListener("focus", focus);
      clearInterval(timer);
    };
  }, [owner, date, compact, revision, busy, edit]);
  function go(d: string) {
    if (stepDate.safeParse(d).success && d <= today) {
      choose(d === today ? "" : d);
      note("");
      fail("");
      form(null);
    }
  }
  async function save(kind: "count" | "goal" | "clear" | "unset", amount?: string) {
    if (busy || !data) return;
    const n = parseCount(amount ?? "");
    if ((kind === "count" || kind === "goal") && (n === null || (kind === "goal" && !n))) {
      fail("Enter a whole number up to 250,000. Goals must be positive.");
      return;
    }
    lock(true);
    note("");
    fail("");
    try {
      const db = createClient();
      const result =
        kind === "goal"
          ? await db.from("step_goals").upsert({ user_id: owner, goal: n! }).select("goal").single()
          : kind === "unset"
            ? await db.from("step_goals").delete().eq("user_id", owner)
            : kind === "clear"
              ? await db.from("step_days").delete().eq("user_id", owner).eq("day", date)
              : await db
                  .from("step_days")
                  .upsert({ user_id: owner, day: date, manual: n }, { onConflict: "user_id,day" })
                  .select("manual")
                  .single();
      if (result.error) throw Error();
      form(null);
      note(
        kind === "goal"
          ? "Step goal saved."
          : kind === "count"
            ? "Steps saved."
            : kind === "unset"
              ? "Goal removed."
              : "Daily steps removed.",
      );
    } catch {
      fail("Change could not be confirmed. Refresh and check before retrying.");
    } finally {
      lock(false);
    }
  }
  async function restore() {
    lock(true);
    fail("");
    note("");
    try {
      const { error } = await createClient()
        .from("step_days")
        .update({ manual: null })
        .eq("user_id", owner)
        .eq("day", date)
        .select("tracked")
        .single();
      if (error) throw Error();
      note("Using the synced total.");
    } catch {
      fail("Unable to restore the tracker total.");
    } finally {
      lock(false);
    }
  }
  const paused = busy || !!edit;
  return (
    <div className={compact ? "panel space-y-4" : "mx-auto grid max-w-5xl gap-5 lg:grid-cols-2"}>
      <section className={compact ? "space-y-4" : "panel space-y-4 min-w-0"}>
        <div className="flex items-center justify-between">
          <h2>
            <Footprints />
            Daily steps
          </h2>
          {compact ? (
            <Link
              href="/progress?view=steps"
              className="inline-flex items-center gap-1 font-semibold text-accent"
            >
              View steps <ArrowUpRight size={17} />
            </Link>
          ) : (
            <Button
              aria-label="Refresh steps"
              variant="ghost"
              disabled={paused}
              onClick={() => reload((r) => r + 1)}
            >
              <RefreshCw size={18} />
            </Button>
          )}
        </div>
        {!compact && (
          <div className="flex items-center gap-2">
            <Button
              size="icon"
              variant="outline"
              aria-label="Previous day"
              disabled={paused || date <= "1900-01-01"}
              onClick={() => go(shiftDate(date, -1))}
            >
              <ChevronLeft />
            </Button>
            <Input
              type="date"
              aria-label="Step date"
              className="min-w-0 grow w-0 px-2"
              value={date}
              min="1900-01-01"
              max={today}
              disabled={paused}
              onChange={(e) => go(e.target.value)}
            />
            <Button
              size="icon"
              variant="outline"
              disabled={date >= today || paused}
              aria-label="Next day"
              onClick={() => go(shiftDate(date, 1))}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
        {date !== today && (
          <button className="font-semibold text-accent" disabled={paused} onClick={() => go(today)}>
            Back to today
          </button>
        )}
        {data ? (
          <>
            <div className="flex items-center gap-4">
              <div
                className="week-ring shrink-0"
                style={{ background: "conic-gradient(hsl(var(--accent)) " + pct + "%, hsl(var(--muted)) 0)" }}
              >
                <strong>{goal && value != null ? Math.floor(pct) + "%" : <Footprints size={28} />}</strong>
              </div>
              <div className="min-w-0">
                <p className="text-3xl font-bold tabular-nums">
                  {value === null ? "—" : fmt(value)} <span className="text-sm font-medium">steps</span>
                </p>
                <p className="text-sm text-muted-foreground">{goal ? "Goal " + fmt(goal) : "No goal set"}</p>
                <p className="font-semibold text-accent">
                  {value == null
                    ? "No entry yet"
                    : goal
                      ? value >= goal
                        ? "Goal reached"
                        : fmt(goal - value) + " to go"
                      : ""}
                </p>
              </div>
            </div>
            {row && value !== null && (
              <p className="text-sm text-muted-foreground">
                {row.manual != null
                  ? "Manual total"
                  : row.source === "Tracker"
                    ? "Android Health Connect"
                    : row.source}
                {row.manual == null && row.received_at
                  ? " · " +
                    new Date(row.received_at).toLocaleString("en-AU", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })
                  : ""}
              </p>
            )}
            {edit ? (
              <form
                key={edit + date}
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save(edit, String(new FormData(e.currentTarget).get("steps")));
                }}
              >
                <label className="block font-medium">
                  {edit === "goal" ? "Daily step goal" : "Total steps for " + label(date)}
                  <Input
                    name="steps"
                    inputMode="numeric"
                    required
                    defaultValue={(edit === "goal" ? goal : value) ?? ""}
                  />
                </label>
                {edit === "count" && (
                  <p className="text-sm text-muted-foreground">
                    Enter the entire day’s count. A manual total takes priority over syncs for this date.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button disabled={busy}>{edit === "goal" ? "Save step goal" : "Save steps"}</Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      form(null);
                      fail("");
                    }}
                  >
                    Cancel
                  </Button>
                  {edit === "goal" && goal && (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        if (confirm("Remove your step goal?")) void save("unset");
                      }}
                    >
                      Remove goal
                    </Button>
                  )}
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy}
                  onClick={() => {
                    note("");
                    form("count");
                  }}
                >
                  {value == null ? "Log steps" : "Edit steps"}
                </Button>
                <Button
                  disabled={busy}
                  variant="outline"
                  onClick={() => {
                    note("");
                    form("goal");
                  }}
                >
                  {goal ? "Edit goal" : "Set step goal"}
                </Button>
              </div>
            )}
            {!compact && !edit && row && value != null && (
              <div className="flex flex-wrap gap-2">
                {row.manual !== null && row.tracked !== null && (
                  <Button disabled={busy} variant="secondary" onClick={() => void restore()}>
                    Use synced total ({fmt(row.tracked)})
                  </Button>
                )}
                <Button
                  disabled={busy}
                  variant="ghost"
                  onClick={() => {
                    if (confirm("Remove all step totals for this date? A later sync can add them again."))
                      void save("clear");
                  }}
                >
                  Remove entry
                </Button>
              </div>
            )}
          </>
        ) : (
          !error && !readError && <p>Loading steps…</p>
        )}
        {(error || readError) && <p role="alert">{error || readError}</p>}
        <p role="status">{message}</p>
        {compact && (
          <Link className="block text-sm font-semibold text-accent" href="/progress?view=steps#trackers">
            Activity trackers
          </Link>
        )}
      </section>
      {!compact && data && (
        <>
          <section className="panel min-w-0 space-y-4">
            <h2>Week of {label(stats.days[0].date)}</h2>
            <p className="text-2xl font-bold">{fmt(stats.sum)} steps</p>
            <div className="grid grid-cols-7 gap-1">
              {stats.days.map((d, i) => (
                <button
                  key={d.date}
                  aria-pressed={date === d.date}
                  aria-label={d.date + " " + (d.value ?? "unlogged")}
                  disabled={paused || d.date > today || d.date < "1900-01-01"}
                  className={
                    "flex min-w-0 flex-col items-center gap-2 rounded-xl py-2 text-xs disabled:opacity-50 " +
                    (date === d.date ? "bg-secondary" : "")
                  }
                  onClick={() => go(d.date)}
                >
                  <div className="flex h-24 w-3 items-end rounded-full bg-muted">
                    <div
                      className={"w-full rounded-full " + (d.hit ? "bg-accent" : "bg-accent/60")}
                      style={{ height: (100 * (d.value ?? 0)) / peak + "%" }}
                    />
                  </div>
                  {["M", "T", "W", "T", "F", "S", "S"][i]}
                  <span>
                    {d.value === null ? "—" : d.value >= 1000 ? +(d.value / 1000).toFixed(1) + "k" : d.value}
                  </span>
                </button>
              ))}
            </div>
            <p>
              {stats.logged} days logged ·{" "}
              {stats.average == null ? "No average yet" : fmt(stats.average) + " average"}
            </p>
            {goal && (
              <p className="text-sm text-muted-foreground">{stats.hits} days at or above your current goal</p>
            )}
          </section>
          <Trackers owner={owner} today={today} link={data.link} refresh={() => reload((r) => r + 1)} />
        </>
      )}
    </div>
  );
}
