import assert from "node:assert/strict";
import test from "node:test";

import { buildRollingMonthTrend } from "./dashboard-trend.ts";

test("rolling trend always contains 12 consecutive months", () => {
  const trend = buildRollingMonthTrend([], "en-US", new Date(2026, 2, 15));

  assert.equal(trend.length, 12);
  assert.equal(trend[0].key, "2025-04");
  assert.equal(trend.at(-1)?.key, "2026-03");
});

test("rolling trend fills empty months and keeps matching counts", () => {
  const trend = buildRollingMonthTrend(
    [
      { label: "2025-11", name: null, count: 2 },
      { label: "2026-03", name: null, count: 1 },
      { label: "2024-01", name: null, count: 9 },
    ],
    "en-US",
    new Date(2026, 2, 15),
  );

  assert.equal(trend.find((item) => item.key === "2025-11")?.count, 2);
  assert.equal(trend.find((item) => item.key === "2026-02")?.count, 0);
  assert.equal(trend.at(-1)?.count, 1);
  assert.ok(trend.every((item) => item.shortLabel && item.label));
});

test("rolling trend labels follow the active locale", () => {
  const trend = buildRollingMonthTrend([], "zh-CN", new Date(2026, 0, 1));

  assert.match(trend[0].label, /2025/);
  assert.match(trend[0].shortLabel, /月/);
  assert.equal(trend.at(-1)?.key, "2026-01");
});
