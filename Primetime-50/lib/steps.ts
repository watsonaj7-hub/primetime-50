import { z } from "zod";
import { shiftDate } from "@/lib/nutrition/food";
export const stepCount = z.number().int().min(0).max(250000);
export const stepDate = z
  .string()
  .date()
  .min(10)
  .refine((d) => d >= "1900-01-01" && d <= "2100-12-31");
export type StepDay = {
  day: string;
  manual: number | null;
  tracked: number | null;
  source: string | null;
  received_at: string | null;
};
export function total(row?: StepDay) {
  return row?.manual ?? row?.tracked ?? null;
}
export function parseCount(value: string) {
  if (!/^\d{1,6}$/.test(value.trim())) return null;
  const n = stepCount.safeParse(Number(value));
  return n.success ? n.data : null;
}
export function week(day: string, rows: StepDay[], goal: number | null) {
  const first = shiftDate(day, -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = shiftDate(first, i),
      value = total(rows.find((r) => r.day === date));
    return { date, value, hit: goal !== null && value !== null && value >= goal };
  });
  const sum = days.reduce((s, d) => s + (d.value ?? 0), 0),
    logged = days.filter((d) => d.value !== null).length;
  return {
    days,
    sum,
    logged,
    average: logged ? Math.round(sum / logged) : null,
    hits: days.filter((d) => d.hit).length,
  };
}
export function parseStepsCSV(text: string, today: string) {
  const lines = text.trim().split(/\r?\n/);
  const header =
    lines
      .shift()
      ?.toLowerCase()
      .replaceAll('"', "")
      .split(",")
      .map((s) => s.trim()) ?? [];
  const di = header.indexOf("date"),
    si = header.indexOf("steps");
  if (di < 0 || si < 0 || !lines.length || lines.length > 366)
    throw Error("Use a CSV with Date and Steps columns and 1–366 daily totals.");
  const seen = new Set<string>();
  return lines
    .map((line, i) => {
      if (line.length > 2048) throw Error("CSV row is too long.");
      const cells = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((s) => s.trim().replace(/^"|"$/g, ""));
      const day = cells[di] ?? "",
        raw = cells[si] ?? "";
      const steps = parseCount(/^\d{1,3}(,\d{3})+$/.test(raw) ? raw.replaceAll(",", "") : raw);
      if (
        cells.length !== header.length ||
        !stepDate.safeParse(day).success ||
        day > today ||
        steps === null ||
        seen.has(day)
      )
        throw Error(
          "Check row " + (i + 2) + ". Use one YYYY-MM-DD date per day through today and a whole step count.",
        );
      seen.add(day);
      return { day, steps };
    })
    .sort((a, b) => a.day.localeCompare(b.day));
}
