import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_GOALS, goalRing, normalizeDayGoals, phoneGoalOn, stepGoal } from "../src/domain/dayGoals.ts";

test("目標：読めない値は、はじめの目標。はしより外は、はしで止まる", () => {
  assert.deepEqual(normalizeDayGoals(null), DEFAULT_GOALS);
  assert.deepEqual(normalizeDayGoals({ sleepMin: "7", phoneMin: 9999 }), { ...DEFAULT_GOALS, phoneMin: 720 });
  const g = { sleepMin: 420, phoneMin: 15, phoneOffMin: 300 };
  assert.deepEqual(stepGoal(g, "sleepMin", 1), { sleepMin: 435, phoneMin: 15, phoneOffMin: 300 });
  assert.deepEqual(stepGoal(g, "phoneMin", -1), g);
});

test("輪：睡眠は目標で1周、長く寝ても足さない。スマホは超えた分だけ重ねる", () => {
  assert.deepEqual(goalRing("sleep", 210, 420), { fill: 0.5, over: 0, reached: false });
  assert.deepEqual(goalRing("sleep", 420, 420), { fill: 1, over: 0, reached: true });
  assert.deepEqual(goalRing("sleep", 540, 420), { fill: 1, over: 0, reached: true });
  assert.deepEqual(goalRing("phone", 120, 120), { fill: 1, over: 0, reached: false });
  assert.deepEqual(goalRing("phone", 180, 120), { fill: 1, over: 0.5, reached: false });
  assert.deepEqual(goalRing("phone", 600, 120), { fill: 1, over: 1, reached: false });
  assert.deepEqual(goalRing("phone", null, 120), { fill: 0, over: 0, reached: false });
});

test("はじめの目標は睡眠7:30・平日3:00・土日5:00。曜日だけで分ける（祝日は平日）", () => {
  assert.deepEqual(DEFAULT_GOALS, { sleepMin: 450, phoneMin: 180, phoneOffMin: 300 });
  const on = (d: string): number => phoneGoalOn(DEFAULT_GOALS, d);
  assert.deepEqual(["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2027-01-01"].map(on), [180, 300, 300, 180, 180]);
});
