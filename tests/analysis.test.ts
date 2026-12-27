import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBodyDayPlain, shiftDate, type BodyDay } from "../src/domain/body.ts";
import { normalizePhoneDay, type PhoneMap } from "../src/domain/phone.ts";
import { moodGroups, moodSleepGap, weekPhone } from "../src/domain/analysis.ts";

const TODAY = "2026-12-27";
/** clock は寝た時刻（「23:10」。12時より前なら日付が変わったあと）、sleep は眠った分。起きるまでに10分は起きている */
const night = (date: string, clock: string, sleep: number): BodyDay => {
  const [h, m] = clock.split(":").map(Number);
  const [y, mo, d] = date.split("-").map(Number);
  const start = new Date(y, mo - 1, h < 12 ? d : d - 1, h, m).getTime();
  return normalizeBodyDayPlain(date, { sleepMin: sleep, sleepStartMs: start, sleepEndMs: start + (sleep + 10) * 60_000 });
};
const back = (n: number): string => shiftDate(TODAY, -n);


test("体調の差：3日に足りないグループは平均を出さず、くらべない", () => {
  const days = [0, 1, 2, 3, 4, 5, 6].map((n) => night(back(n), n < 3 ? "22:40" : "23:40", n < 3 ? 420 : 350));
  const rate = (d: string): number | null => (d === back(6) ? 3 : d >= back(2) ? 2 : 1);
  const groups = moodGroups(days, rate, {});
  assert.deepEqual(groups.map((g) => [g.rating, g.n, g.sleep, g.bed, g.bedPhone]), [[3, 1, null, null, null], [2, 3, 420, 640, null], [1, 3, 350, 700, null]]);
  const gap = moodSleepGap(groups);
  assert.equal(gap?.good.rating, 2);
  assert.equal(gap?.bad.rating, 1);
  assert.equal(gap?.diff, 70);
  assert.equal(gap?.clear, true);
  assert.equal(moodSleepGap(moodGroups(days, () => 2, {})), null);
});

test("スマホの7日平均：途中までの今日は入れない。前の7日との差は、どちらも3日分あるときだけ", () => {
  const day = (n: number, min: number, full = true) => normalizePhoneDay(back(n), { totalSec: min * 60, untilMs: full ? new Date(2027, 0, 5).getTime() : new Date(2026, 11, 27, 18).getTime() });
  const map = (list: ReturnType<typeof day>[]): PhoneMap => Object.fromEntries(list.map((p) => [p.date, p]));
  const now = [day(0, 30, false), day(1, 100), day(2, 120), day(3, 140)];
  assert.deepEqual(weekPhone(map(now), TODAY), { now: { days: 3, min: 120 }, delta: null });
  assert.deepEqual(weekPhone(map([...now, day(7, 90), day(8, 90)]), TODAY).delta, null);
  assert.deepEqual(weekPhone(map([...now, day(7, 90), day(8, 90), day(9, 90)]), TODAY).delta, 30);
  assert.deepEqual(weekPhone({}, TODAY), { now: null, delta: null });
});
