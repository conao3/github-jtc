import { formatJapaneseEraDate } from "./github.ts";

const BAR_DAYS = 30;

interface CommittedEntry {
  readonly committedDate: string;
}

function getLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function buildCommitBars(
  commits: ReadonlyArray<CommittedEntry>,
): Array<{ readonly label: string; readonly count: number }> {
  if (commits.length === 0) {
    return [];
  }

  const latestDate = commits[0]?.committedDate ?? new Date().toISOString();
  const end = new Date(latestDate);
  end.setHours(0, 0, 0, 0);

  const counts = new Map<string, number>();
  for (const commit of commits) {
    const key = getLocalDateKey(new Date(commit.committedDate));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const bars: Array<{ readonly label: string; readonly count: number }> = [];
  for (let offset = BAR_DAYS - 1; offset >= 0; offset -= 1) {
    const current = new Date(end);
    current.setDate(end.getDate() - offset);
    const key = getLocalDateKey(current);
    bars.push({
      label: formatJapaneseEraDate(current.toISOString()),
      count: counts.get(key) ?? 0,
    });
  }

  return bars;
}

function parseDateInput(value: string, endOfDay: boolean): number | null {
  if (value.trim().length === 0) {
    return null;
  }

  const trimmed = value.trim();
  // A date-only ISO string is parsed as UTC, while the filter means a local calendar day.
  const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T00:00:00` : trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  if (endOfDay) {
    parsed.setHours(23, 59, 59, 999);
  } else {
    parsed.setHours(0, 0, 0, 0);
  }

  return parsed.getTime();
}

export function toGitTimestamp(value: string, endOfDay: boolean): string | undefined {
  const timestamp = parseDateInput(value, endOfDay);

  if (timestamp === null) {
    return undefined;
  }

  return new Date(timestamp).toISOString();
}
