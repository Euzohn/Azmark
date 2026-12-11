import type { BreakdownItem } from "./types.ts";

export interface RollingMonthPoint {
  key: string;
  label: string;
  shortLabel: string;
  count: number;
}

/** Build a zero-filled rolling window ending at the current calendar month. */
export function buildRollingMonthTrend(
  byMonth: readonly BreakdownItem[],
  locale: string,
  now: Date = new Date(),
  length = 12,
): RollingMonthPoint[] {
  const counts = new Map(byMonth.map((item) => [item.label, item.count]));
  const shortFormatter = new Intl.DateTimeFormat(locale, { month: "short" });
  const longFormatter = new Intl.DateTimeFormat(locale, { year: "numeric", month: "long" });

  return Array.from({ length }, (_, index) => {
    const offset = length - 1 - index;
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

    return {
      key,
      label: longFormatter.format(date),
      shortLabel: shortFormatter.format(date),
      count: counts.get(key) ?? 0,
    };
  });
}
