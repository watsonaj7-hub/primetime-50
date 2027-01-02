"use client";
import { useEffect, useRef, useState } from "react";
import { Watch, Smartphone } from "lucide-react";
import { Button } from "./ui/button";
import { parseStepsCSV } from "@/lib/steps";
import { supabaseConfig } from "@/lib/config/public";
import { createClient } from "@/lib/supabase/browser";

type Device = { provider: string; zone: string; last_sync: string | null; expires_at: string };
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const names = { "Apple Health": "Apple Health", Tracker: "Android Health Connect" };
type Platform = keyof typeof names;
export function Trackers({
  owner,
  today,
  link,
  refresh,
}: {
  owner: string;
  today: string;
  link: Device | null;
  refresh: () => void;
}) {
  const [platform, select] = useState<Platform>("Apple Health"),
    [busy, lock] = useState(false),
    [status, say] = useState("");
  const [secret, setSecret] = useState(""),
    [batch, preview] = useState<ReturnType<typeof parseStepsCSV>>([]);
  const section = useRef<HTMLElement>(null);
  const cfg = supabaseConfig();
  const expired = link && Date.parse(link.expires_at) <= Date.now();
  useEffect(() => {
    if (location.hash === "#trackers") section.current?.scrollIntoView();
  }, []);
  useEffect(() => {
    if (!secret) return;
    const clear = () => setSecret("");
    const id = setTimeout(clear, 15 * 60000);
    window.addEventListener("pagehide", clear);
    return () => {
      clearTimeout(id);
      window.removeEventListener("pagehide", clear);
    };
  }, [secret]);
  async function act(action: "pair" | "remove" | "import") {
    if (busy) return;
    if (action === "pair" && link && !confirm("Replace the existing connection? Its key will stop working."))
      return;
    if (action === "remove" && !confirm("Disconnect the tracker? Saved daily totals will remain.")) return;
    lock(true);
    say("");
    try {
      const db = createClient();
      if ((await db.auth.getUser()).data.user?.id !== owner) throw Error();
      if (action === "pair") {
        const key = hex(crypto.getRandomValues(new Uint8Array(32)));
        const key_hash = hex(
          new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))),
        );
        const { error } = await db.rpc("link_step_device", {
          provider_name: platform,
          zone_name: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          key_hash,
        });
        if (error) throw Error();
        setSecret(key);
        say("Setup ready. Copy the values below into your phone automation.");
      } else if (action === "remove") {
        const { error } = await db
          .from("step_links")
          .delete()
          .eq("user_id", owner)
          .select("user_id")
          .single();
        if (error) throw Error();
        setSecret("");
        say("Disconnected. Remove the automation on your phone too.");
      } else {
        if (!batch.length) return;
        const received_at = new Date().toISOString();
        const { error } = await db.from("step_days").upsert(
          batch.map((r) => ({ user_id: owner, day: r.day, tracked: r.steps, source: "CSV", received_at })),
          { onConflict: "user_id,day" },
        );
        if (error) throw Error();
        say("Imported " + batch.length + " daily totals.");
        preview([]);
      }
      refresh();
    } catch {
      say("Could not confirm this change. Refresh and check before retrying.");
    } finally {
      lock(false);
    }
  }
  async function copy(name: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      say(name + " copied. Paste it into your automation.");
    } catch {
      say("Clipboard access was blocked. Allow clipboard access and retry.");
    }
  }
  return (
    <section className="panel space-y-4 lg:col-span-2 scroll-mt-24 min-w-0" id="trackers" ref={section}>
      <h2>
        <Watch />
        Activity trackers
      </h2>
      <p>
        Send a daily step total from your phone. Setup uses a phone automation and requires permission to read
        steps. No workout, heart rate or location data is needed.
      </p>
      {link && (
        <div className="rounded-xl bg-muted p-4 space-y-2">
          <strong>{link.provider === "Tracker" ? names.Tracker : names["Apple Health"]}</strong>
          <p>
            {expired
              ? "Connection expired"
              : link.last_sync
                ? "Last sync · " + new Date(link.last_sync).toLocaleString("en-AU")
                : "Waiting for first sync"}
          </p>
          <p className="text-sm">
            {link.zone} · Expires {new Date(link.expires_at).toLocaleDateString("en-AU")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy} onClick={refresh}>
              Check sync
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => void act("remove")}>
              Disconnect
            </Button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(names) as Platform[]).map((p) => (
          <Button
            key={p}
            aria-pressed={platform === p}
            disabled={busy || !!secret}
            variant={p === platform ? "secondary" : "outline"}
            onClick={() => {
              select(p);
              say("");
            }}
          >
            <Smartphone size={18} />
            {names[p]}
          </Button>
        ))}
      </div>
      <div className="space-y-3 text-sm">
        {platform === "Apple Health" ? (
          <>
            <h3 className="font-bold text-base">iPhone or Apple Watch via Shortcuts</h3>
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                On iPhone, open Shortcuts and create a shortcut. Add <b>Find Health Samples</b>. Choose Steps,
                start date today and a single source (watch or phone) to avoid counting overlapping samples.
                Allow access to steps only.
              </li>
              <li>
                Get the samples’ <b>Value</b> using Get Details of Health Samples, then use{" "}
                <b>Calculate Statistics → Sum</b> and round to a whole number. Stop if no samples are
                available.
              </li>
              <li>
                Add <b>Get Contents of URL</b>. Use the URL below, method POST and the two headers. Set
                Request Body to JSON. Add a Number field named <b>steps</b> with the rounded sum.
              </li>
              <li>
                Run once and compare with your chosen device. Then schedule a daily Time of Day automation in
                Shortcuts. Health data may require the phone to be unlocked. A single device can differ from
                Apple Health’s combined total.
              </li>
            </ol>
          </>
        ) : (
          <>
            <h3 className="font-bold text-base">Android via Health Connect and Tasker</h3>
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                Enable your phone or watch app to write steps into Health Connect. This setup needs Tasker
                (may cost extra) and a compatible{" "}
                <a
                  className="underline"
                  href="https://github.com/RafhaanShah/TaskerHealthConnect"
                  target="_blank"
                  rel="noreferrer"
                >
                  Tasker Health Connect plugin
                </a>
                .
              </li>
              <li>
                Create a Tasker task using the plugin’s aggregate action. Allow reading steps only. Select the
                Steps total from local midnight to now. Extract the numeric total from the returned JSON into{" "}
                <b>%steps</b>. Skip empty results.
              </li>
              <li>
                Add HTTP Request with POST, the URL and headers below, and Content-Type application/json. Use
                the body <code>{'{"steps":%steps}'}</code>. Send only the total.
              </li>
              <li>
                Run the task once and compare the result with Health Connect. Add a daily Time profile if
                background reads are available, or run it manually.
              </li>
            </ol>
          </>
        )}
        <p>
          One device connection per account. Its private key can only submit steps for today or yesterday, for
          90 days. Repeat syncs replace the tracker total. Manual entries take priority. Disconnect anytime to
          revoke access.
        </p>
      </div>
      {secret && cfg ? (
        <div className="space-y-3 border rounded-xl p-4">
          <p>
            Copy each value separately. Keep the private key out of URLs and shared shortcuts. It disappears
            after 15 minutes or when you leave this page.
          </p>
          {(
            [
              ["POST URL", cfg.url + "/rest/v1/rpc/push_step_total"],
              ["apikey", cfg.key],
              ["x-step-key", secret],
            ] as const
          ).map(([name, value]) => (
            <div className="flex flex-wrap gap-2 items-center justify-between" key={name}>
              <code>{name}</code>
              <Button variant="outline" onClick={() => void copy(name, value)}>
                Copy {name}
              </Button>
            </div>
          ))}
          <Button
            onClick={() => {
              setSecret("");
              say("Setup values hidden.");
            }}
          >
            Hide setup values
          </Button>
        </div>
      ) : (
        <Button className="whitespace-normal" disabled={busy} onClick={() => void act("pair")}>
          {link ? "Replace connection" : "Create connection"}
        </Button>
      )}
      <p role="status" aria-live="polite">
        {status}
      </p>
      <details className="border-t pt-3">
        <summary className="cursor-pointer font-bold">Import daily totals from CSV</summary>
        <div className="space-y-3 mt-3">
          <p>
            Choose a CSV with Date and Steps columns, for example 2027-01-01,6500. Only those two columns are
            used. Up to 366 days, one row per date.
          </p>
          <input
            type="file"
            className="w-full min-w-0"
            aria-label="Step CSV"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              preview([]);
              say("");
              if (!file) return;
              try {
                if (file.size > 512000) throw Error("Use a file under 500 KB.");
                preview(parseStepsCSV(await file.text(), today));
              } catch (err) {
                say(err instanceof Error ? err.message : "Check the file format.");
              }
            }}
          />
          {batch.length > 0 && (
            <>
              <p>
                {batch.length} days · {batch[0].day} to {batch[batch.length - 1].day}. Import replaces synced
                totals on those days and keeps manual corrections.
              </p>
              <Button disabled={busy} onClick={() => void act("import")}>
                Import steps
              </Button>{" "}
              <Button disabled={busy} variant="ghost" onClick={() => preview([])}>
                Cancel import
              </Button>
            </>
          )}
        </div>
      </details>
    </section>
  );
}
