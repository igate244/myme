import assert from "node:assert/strict";
import test from "node:test";
import { monthMarks, weekMeans, weeksUpTo } from "../src/domain/year.ts";

test("年：今日で終わる7日ずつを52週、すき間なく古い順に", () => {
  const weeks = weeksUpTo("2026-12-27");
  assert.equal(weeks.length, 52);
  assert.deepEqual(weeks[51], ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
  assert.equal(weeks[50][6], "2026-12-20");
  assert.equal(weeks[0][0], "2025-12-29");
  assert.equal(new Set(weeks.flat()).size, 364);
});

test("年：週の平均は記録のある日だけ。3日に足りない週は出さない。0は記録として数える", () => {
  const weeks = weeksUpTo("2026-12-27").slice(-3);
  const v: Record<string, number> = { "2026-12-27": 400, "2026-12-26": 420, "2026-12-21": 440, "2026-12-20": 300, "2026-12-19": 300, "2026-12-07": 0, "2026-12-08": 3, "2026-12-09": 6 };
  assert.deepEqual(weekMeans(weeks, (d) => v[d]), [3, null, 420]);
});

test("年：横の目もりは、1日が入っている週。12か月分がならぶ", () => {
  const marks = monthMarks(weeksUpTo("2026-12-27"));
  assert.deepEqual(marks.map((m) => m.month), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(marks[0].at, 0); // 2026-01-01
});
