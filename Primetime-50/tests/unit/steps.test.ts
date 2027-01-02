import { expect, it } from "vitest";
import { parseCount, parseStepsCSV, total, week } from "@/lib/steps";

const today = "2027-01-02";
const row = { day: today, manual: null, tracked: 8000, source: null, received_at: null };

it("accepts zero and validates whole daily counts", () => {
  expect(parseCount("0")).toBe(0);
  expect(parseCount(" 250000 ")).toBe(250000);
  for (const value of ["", "-1", "0.5", "1e4", "250001"]) expect(parseCount(value)).toBeNull();
});

it("keeps a manual override separate from the tracker total", () => {
  expect(total()).toBeNull();
  expect(total(row)).toBe(8000);
  expect(total({ ...row, manual: 0 })).toBe(0);
});

it("counts recorded zeros but excludes missing days and adjacent weeks", () => {
  const result = week(today, [row, { ...row, day: "2026-12-28", manual: 0 },
    { ...row, day: "2026-12-27" }, { ...row, day: "2027-01-04" }], 8000);
  expect(result).toMatchObject({ sum: 8000, logged: 2, average: 4000, hits: 1 });
  expect(result.days[6].date).toBe("2027-01-03");
  expect(week(today, [], null).average).toBeNull();
});

it("imports quoted thousands and sorts by day", () => {
  expect(parseStepsCSV('Steps,Date\r\n"8,000",2027-01-02\r\n0,2027-01-01', today)).toEqual([
    { day: "2027-01-01", steps: 0 }, { day: today, steps: 8000 },
  ]);
});

it("rejects invalid, future, duplicate and oversized imports", () => {
  for (const data of ["2026-02-29,1", "2027-01-03,1", "2027-01-01,1\n2027-01-01,2",
    "2027-01-01,-1", ",".repeat(3000), "2027-01-01,1\n".repeat(367)])
    expect(() => parseStepsCSV("Date,Steps\n" + data, today)).toThrow();
});
