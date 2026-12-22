"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function Recovery({ summary }: { summary: string }) {
  const [feel, setFeel] = useState("");
  const [note, setNote] = useState("");
  function download() {
    const blob = new Blob(
      [summary, "\nRecovery check-in: ", feel || "Skipped", "\n", note],
      { type: "text/plain;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "PrimeFit-session.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="text-xl font-bold">Recovery check-in</h2>
      <p>How do you feel after this session?</p>
      <div className="flex flex-wrap gap-2">
        {["Fresh", "Tired", "Exhausted"].map((v) => (
          <Button
            type="button"
            key={v}
            aria-pressed={feel === v}
            variant={feel === v ? "default" : "outline"}
            onClick={() => setFeel(feel === v ? "" : v)}
          >
            {v}
          </Button>
        ))}
      </div>
      <label className="block">
        Notes for next time
        <textarea
          className="block w-full rounded-lg border p-3"
          maxLength={600}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <p className="text-sm">
        Your feedback stays on this page unless you download it. It does not
        change your next workout.
      </p>
      <Button type="button" onClick={download}>
        Download session notes
      </Button>
    </section>
  );
}
