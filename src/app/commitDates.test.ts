import { afterEach, describe, expect, test } from "bun:test";

import { buildCommitBars, toGitTimestamp } from "./commitDates.ts";

const originalTimeZone = process.env["TZ"];

afterEach(() => {
  process.env["TZ"] = originalTimeZone ?? "UTC";
});

describe("toGitTimestamp", () => {
  test.each([
    ["Asia/Tokyo", "2026-01-14T15:00:00.000Z", "2026-01-15T14:59:59.999Z"],
    ["UTC", "2026-01-15T00:00:00.000Z", "2026-01-15T23:59:59.999Z"],
    ["America/Los_Angeles", "2026-01-15T08:00:00.000Z", "2026-01-16T07:59:59.999Z"],
  ])("covers the selected local day in %s", (timeZone, start, end) => {
    process.env["TZ"] = timeZone;
    expect(toGitTimestamp("2026-01-15", false)).toBe(start);
    expect(toGitTimestamp("2026-01-15", true)).toBe(end);
  });

  test("ignores empty and invalid input", () => {
    expect(toGitTimestamp(" ", false)).toBeUndefined();
    expect(toGitTimestamp("invalid", false)).toBeUndefined();
  });
});

describe("buildCommitBars", () => {
  test("is empty without commits", () => {
    expect(buildCommitBars([])).toEqual([]);
  });

  test.each(["Asia/Tokyo", "UTC", "Europe/London", "America/Los_Angeles"])(
    "counts each commit once across a daylight saving change in %s",
    (timeZone) => {
      process.env["TZ"] = timeZone;
      const commits = [
        { committedDate: "2026-03-31T12:00:00Z" },
        { committedDate: "2026-03-30T12:00:00Z" },
        { committedDate: "2026-03-29T12:00:00Z" },
      ];
      const bars = buildCommitBars(commits);
      expect(bars).toHaveLength(30);
      expect(bars.map(({ count }) => count).reduce((total, count) => total + count, 0)).toBe(3);
      expect(bars.slice(-4).map(({ count }) => count)).toEqual([0, 1, 1, 1]);
    },
  );
});
