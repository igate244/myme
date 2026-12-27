import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBodyDayPlain, shiftDate, type BodyDay } from "../src/domain/body.ts";
import { normalizePhoneDay, type PhoneMap } from "../src/domain/phone.ts";
import { bedLimit, moodGroups, moodSleepGap, sevenNights, tonightOf, weekPhone } from "../src/domain/tonight.ts";

const TODAY = "2026-12-27";
/** clock は寝た時刻（「23:10」。12時より前なら日付が変わったあと）、sleep は眠った分。起きるまでに10分は起きている */
const night = (date: string, clock: string, sleep: number): BodyDay => {
  const [h, m] = clock.split(":").map(Number);
  const [y, mo, d] = date.split("-").map(Number);
  const start = new Date(y, mo - 1, h < 12 ? d : d - 1, h, m).getTime();
  return normalizeBodyDayPlain(date, { sleepMin: sleep, sleepStartMs: start, sleepEndMs: start + (sleep + 10) * 60_000 });
};
const back = (n: number): string => shiftDate(TODAY, -n);
const use = (day: BodyDay, bedMin: number) => normalizePhoneDay(day.date, { totalSec: 7200, bedSec: bedMin * 60, bedAtMs: day.sleepStartMs });
const limit = bedLimit({ bed: "22:00" });

test("この7晩：22:30ちょうどまでが入る。記録の無い晩は数えない", () => {
  const list = sevenNights([night(back(0), "22:30", 400), night(back(1), "22:31", 400), night(back(3), "0:10", 300)], limit, TODAY);
  assert.deepEqual(list.map((n) => n.ok), [false, false, false, false, false, false, true]);
  assert.equal(list[3].min, 730);
  assert.equal(list[4].min, null);
});

test("今夜の一手：遅く寝ているときは寝る時刻。いつもの時刻に起きたら眠れる分も出す", () => {
  const days = [0, 1, 2, 3].map((n) => night(back(n), "23:20", 360)); // 5:30 に起きる
  const t = tonightOf(days, {}, limit, TODAY);
  assert.equal(t.kind, "bed");
  if (t.kind !== "bed") return;
  assert.equal(t.avg, 680);
  assert.equal(t.wake, 5 * 60 + 30 + 720);
  assert.equal(t.sleepMin, 7 * 60 - 10); // 22:30→5:30 から、いつも起きている10分を引く
});

test("今夜の一手：記録が3晩に足りないあいだは待つ", () => {
  assert.deepEqual(tonightOf([night(back(0), "23:20", 360)], {}, limit, TODAY), { kind: "wait", left: 2 });
  assert.deepEqual(tonightOf([], {}, limit, TODAY), { kind: "wait", left: 3 });
});

test("今夜の一手：早く寝ていれば、寝る前のスマホが少ない晩に長く寝ているときだけスマホ", () => {
  const days = [0, 1, 2, 3, 4, 5].map((n) => night(back(n), "22:00", n < 3 ? 440 : 390));
  const phone = (less: number, more: number): PhoneMap => Object.fromEntries(days.map((d, i) => [d.date, use(d, i < 3 ? less : more)]));
  assert.deepEqual(tonightOf(days, phone(5, 35), limit, TODAY), { kind: "phone", under: 20, gain: 50 });
  assert.deepEqual(tonightOf(days, phone(35, 5), limit, TODAY), { kind: "keep", limit, ok: 6, n: 6 }); // 多い晩のほうが長いなら、言わない
  assert.equal(tonightOf(days, {}, limit, TODAY).kind, "keep");
});

test("3・4の日と1・2の日の差：3日に足りないグループは平均を出さず、くらべない", () => {
  const days = [0, 1, 2, 3, 4, 5, 6].map((n) => night(back(n), n < 3 ? "22:40" : "23:40", n < 3 ? 420 : 350));
  const side = (d: string): 1 | 2 | null => (d === back(6) ? null : d >= back(2) ? 2 : 1);
  const groups = moodGroups(days, side, {});
  assert.deepEqual(groups.map((g) => [g.side, g.n, g.sleep, g.bed, g.bedPhone]), [[2, 3, 420, 640, null], [1, 3, 350, 700, null]]);
  const gap = moodSleepGap(groups);
  assert.deepEqual([gap?.good.side, gap?.bad.side, gap?.diff, gap?.clear], [2, 1, 70, true]);
  const few = moodGroups(days, (d) => (d === back(6) ? 2 : 1), {});
  assert.deepEqual([few[0].n, few[0].sleep], [1, null]);
  assert.equal(moodSleepGap(few), null);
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
