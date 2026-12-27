import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_GOALS, goalRing, normalizeDayGoals, stepGoal } from "../src/domain/dayGoals.ts";

test("目標：読めない値は、はじめの目標。はしより外は、はしで止まる", () => {
  assert.deepEqual(normalizeDayGoals(null), DEFAULT_GOALS);
  assert.deepEqual(normalizeDayGoals({ sleepMin: "7", phoneMin: 9999 }), { sleepMin: DEFAULT_GOALS.sleepMin, phoneMin: 720 });
  const g = { sleepMin: 420, phoneMin: 15 };
  assert.deepEqual(stepGoal(g, "sleepMin", 1), { sleepMin: 435, phoneMin: 15 });
  assert.deepEqual(stepGoal(g, "phoneMin", -1), g);
});

test("輪：睡眠は目標で1周、長く寝ても足さない。スマホは超えた分だけ重ねる", () => {
  assert.deepEqual(goalRing("sleepMin", 210, 420), { fill: 0.5, over: 0, reached: false });
  assert.deepEqual(goalRing("sleepMin", 420, 420), { fill: 1, over: 0, reached: true });
  assert.deepEqual(goalRing("sleepMin", 540, 420), { fill: 1, over: 0, reached: true });
  assert.deepEqual(goalRing("phoneMin", 120, 120), { fill: 1, over: 0, reached: false });
  assert.deepEqual(goalRing("phoneMin", 180, 120), { fill: 1, over: 0.5, reached: false });
  assert.deepEqual(goalRing("phoneMin", 600, 120), { fill: 1, over: 1, reached: false });
  assert.deepEqual(goalRing("phoneMin", null, 120), { fill: 0, over: 0, reached: false });
});
