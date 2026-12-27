import assert from "node:assert/strict";
import { test } from "node:test";
import { shiftDate } from "../src/domain/body.ts";
import { appChoices, conditionNote, conditionsOf, normalizePhoneSkip, type ConditionKey } from "../src/domain/condition.ts";
import { normalizePhoneDay, type PhoneMap } from "../src/domain/phone.ts";
import type { SleepScore } from "../src/domain/sleepScore.ts";

const D = "2026-12-20";
const ms = (date: string, h: number, m = 0): number => {
  const [y, mo, d] = date.split("-").map(Number);
  return new Date(y, mo - 1, d, h, m).getTime();
};
/** その日の使用時間（分）。until が無ければ1日分そろっている */
const used = (date: string, min: number, x: { until?: number; apps?: Record<string, number> } = {}) =>
  normalizePhoneDay(date, { totalSec: min * 60, untilMs: x.until === undefined ? ms(shiftDate(date, 1), 0) : ms(date, x.until, 20), apps: JSON.stringify(Object.entries(x.apps ?? {}).map(([n, m]) => ({ n, s: m * 60 }))) });
const phoneOf = (min: number | null, x: Parameters<typeof used>[2] = {}, before = 28, usual = 165): PhoneMap => ({
  ...Object.fromEntries(Array.from({ length: before }, (_, i) => shiftDate(D, -i - 1)).map((d) => [d, used(d, usual, { apps: x.apps })])),
  ...(min === null ? {} : { [D]: used(D, min, x) }),
});
const sleep = (total: number | null): Record<string, SleepScore> => ({ [D]: { total, items: [], got: 0, cover: 100 } });
const one = (rating: number, total: number | null, phone: PhoneMap, skip = normalizePhoneSkip(null)) => conditionsOf({ [D]: rating }, total === null ? {} : sleep(total), phone, skip)[D];
const got = (c: ReturnType<typeof one>, key: ConditionKey): number | null => c.items.find((i) => i.key === key)?.got ?? null;

test("絵のとおり：ふつう25・睡眠68点で27・スマホがいつもより短くて20 → 72", () => {
  const c = one(2, 68, phoneOf(125));
  assert.deepEqual(c.items.map((i) => i.got), [25, 27, 20]);
  assert.deepEqual([c.total, c.cover, c.open], [72, 100, false]);
  assert.equal(c.items[2].note, "2:05　いつもより40分短い");
  assert.equal(conditionNote(c), null);
});

test("はし：いちばん良い日は100、調子だけでは決まらない", () => {
  assert.equal(one(3, 100, phoneOf(60)).total, 100);
  assert.equal(one(1, 0, phoneOf(600)).total, 10);
});

test("調子を付けていない日は出さない。おかしな値も入れない", () => {
  assert.deepEqual(conditionsOf({}, sleep(80), phoneOf(120)), {});
  assert.deepEqual(conditionsOf({ [D]: 9 }, sleep(80), phoneOf(120)), {});
});

test("スマホ：いつもとの差で、15分までは満点、2時間15分長いと0点", () => {
  const p = (min: number) => got(one(2, 70, phoneOf(min)), "phone");
  assert.deepEqual([p(0), p(165), p(180), p(240), p(300), p(500)], [20, 20, 20, 10, 0, 0]);
  assert.match(one(2, 70, phoneOf(167)).items[2].note, /いつもとほぼ同じ/);
  assert.match(one(2, 70, phoneOf(240)).items[2].note, /いつもより1時間15分長い/);
});

test("記録が欠けた日：残りの割合で出す。調子だけの日は点を出さない", () => {
  const noPhone = one(2, 68, {});
  assert.deepEqual([noPhone.got, noPhone.cover, noPhone.total], [52, 80, 65]);
  assert.deepEqual(conditionNote(noPhone), { text: "スマホが入っていないので、残りの割合で計算した", sum: "52 / 80 → 65点" });
  const noSleep = one(3, null, phoneOf(100));
  assert.deepEqual([noSleep.cover, noSleep.total], [60, 100]);
  const only = one(3, null, {});
  assert.equal(only.total, null);
  assert.equal(conditionNote(only)?.text, "睡眠とスマホが入っていないので、点は出していない");
  assert.equal(got(one(2, null, phoneOf(100)), "sleep"), null);
});

test("使い始め：くらべる日が7日分たまるまで、スマホは入れない", () => {
  assert.equal(got(one(2, 68, phoneOf(100, {}, 6)), "phone"), null);
  assert.match(one(2, 68, phoneOf(100, {}, 6)).items[2].note, /あと1日で出せる/);
  assert.equal(got(one(2, 68, phoneOf(100, {}, 7)), "phone"), 20);
});

test("途中までの今日：18時すぎの分から入れて、途中の印を付ける。途中の日は「いつも」に入れない", () => {
  const noon = one(2, 68, phoneOf(30, { until: 12 }));
  assert.deepEqual([got(noon, "phone"), noon.open, noon.total], [null, true, 65]);
  assert.match(noon.items[2].note, /12:20 までの分/);
  const night = one(2, 68, phoneOf(125, { until: 20 }));
  assert.deepEqual([got(night, "phone"), night.open, night.total], [20, true, 72]);
  assert.equal(night.items[2].note, "20:20 までの分 2:05　いつもは1日 2:45");
  const p = { ...phoneOf(165, {}, 7), [shiftDate(D, -1)]: used(shiftDate(D, -1), 10, { until: 9 }) };
  assert.match(one(2, 68, p).items[2].note, /あと1日で出せる/);
});

test("数えないアプリ：その日からも、いつもからも引く", () => {
  const apps = { 地図: 60, 動画: 50 };
  const day = { ...phoneOf(165, { apps: { 動画: 50 } }), [D]: used(D, 285, { apps: { 地図: 120, 動画: 50 } }) };
  assert.equal(got(one(2, 68, day), "phone"), 3);
  const c = one(2, 68, day, { apps: ["地図"] });
  assert.equal(got(c, "phone"), 20);
  assert.match(c.items[2].note, /^2:45　いつもとほぼ同じ/);
  assert.match(one(2, 68, phoneOf(165, { apps }), { apps: ["地図"] }).items[2].note, /^1:45　いつもとほぼ同じ/);
});

test("数えないアプリの選び方：長い順。もう選んだものは、最近使っていなくても出す", () => {
  const phone = phoneOf(165, { apps: { 地図: 10, 動画: 50 } });
  assert.deepEqual(appChoices(phone, { apps: ["カメラ"] }), ["カメラ", "動画", "地図"]);
  assert.deepEqual(normalizePhoneSkip({ apps: ["地図", "地図", "", 3] }), { apps: ["地図"] });
  assert.deepEqual([undefined, null, [], { apps: "x" }].map((x) => normalizePhoneSkip(x).apps), [[], [], [], []]);
});
