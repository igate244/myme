import assert from "node:assert/strict";
import { test } from "node:test";
import { shiftDate } from "../src/domain/body.ts";
import { appChoices, conditionNote, conditionOf, conditionsOf, normalizePhoneSkip, type ConditionKey } from "../src/domain/condition.ts";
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
const one = (total: number | null, phone: PhoneMap, skip = normalizePhoneSkip(null)) => conditionsOf(total === null ? {} : sleep(total), phone, skip)[D];
const got = (c: ReturnType<typeof one>, key: ConditionKey): number | null => c.items.find((i) => i.key === key)?.got ?? null;

test("睡眠68点で46・スマホがいつもより短くて33 → 79", () => {
  const c = one(68, phoneOf(125));
  assert.deepEqual(c.items.map((i) => i.got), [46, 33]);
  assert.deepEqual([c.total, c.open], [79, false]);
  assert.equal(c.items[1].note, "2:05　いつもより40分短い");
  assert.equal(conditionNote(c), null);
  assert.deepEqual([one(100, phoneOf(60)).total, one(0, phoneOf(600)).total], [100, 0]);
});

test("スマホ：いつもとの差で、15分までは満点、2時間15分長いと0点", () => {
  const p = (min: number) => got(one(70, phoneOf(min)), "phone");
  assert.deepEqual([p(0), p(165), p(180), p(240), p(300), p(500)], [33, 33, 33, 17, 0, 0]);
  assert.match(one(70, phoneOf(167)).items[1].note, /いつもとほぼ同じ/);
  assert.match(one(70, phoneOf(240)).items[1].note, /いつもより1時間15分長い/);
});

test("片方だけの日は点を出さない（睡眠の点と同じ数字を、別の名前で出さない）。何も無い日は入らない", () => {
  const noPhone = one(68, {});
  assert.deepEqual([noPhone.total, got(noPhone, "sleep")], [null, 46]);
  assert.equal(conditionNote(noPhone), "スマホがまだ入っていないので、点は出していない");
  const noSleep = one(null, phoneOf(100));
  assert.deepEqual([noSleep.total, got(noSleep, "phone")], [null, 33]);
  assert.equal(conditionNote(noSleep), "睡眠がまだ入っていないので、点は出していない");
  assert.equal(conditionOf(D, {}, {}), undefined);
  assert.deepEqual(conditionsOf({}, {}), {});
});

test("使い始め：くらべる日が7日分たまるまで、スマホは入れない", () => {
  assert.equal(got(one(68, phoneOf(100, {}, 6)), "phone"), null);
  assert.match(one(68, phoneOf(100, {}, 6)).items[1].note, /あと1日で出せる/);
  assert.equal(got(one(68, phoneOf(100, {}, 7)), "phone"), 33);
});

test("途中までの今日：18時すぎの分から入れて、途中の印を付ける。途中の日は「いつも」に入れない", () => {
  const noon = one(68, phoneOf(30, { until: 12 }));
  assert.deepEqual([got(noon, "phone"), noon.open, noon.total], [null, true, null]);
  assert.match(noon.items[1].note, /12:20 までの分/);
  const night = one(68, phoneOf(125, { until: 20 }));
  assert.deepEqual([got(night, "phone"), night.open, night.total], [33, true, 79]);
  assert.equal(night.items[1].note, "20:20 までの分 2:05　いつもは1日 2:45");
  const p = { ...phoneOf(165, {}, 7), [shiftDate(D, -1)]: used(shiftDate(D, -1), 10, { until: 9 }) };
  assert.match(one(68, p).items[1].note, /あと1日で出せる/);
});

test("数えないアプリ：その日からも、いつもからも引く", () => {
  const apps = { 地図: 60, 動画: 50 };
  const day = { ...phoneOf(165, { apps: { 動画: 50 } }), [D]: used(D, 285, { apps: { 地図: 120, 動画: 50 } }) };
  assert.equal(got(one(68, day), "phone"), 4);
  const c = one(68, day, { apps: ["地図"] });
  assert.equal(got(c, "phone"), 33);
  assert.match(c.items[1].note, /^2:45　いつもとほぼ同じ/);
  assert.match(one(68, phoneOf(165, { apps }), { apps: ["地図"] }).items[1].note, /^1:45　いつもとほぼ同じ/);
});

test("数えないアプリの選び方：長い順。もう選んだものは、最近使っていなくても出す", () => {
  const phone = phoneOf(165, { apps: { 地図: 10, 動画: 50 } });
  assert.deepEqual(appChoices(phone, { apps: ["カメラ"] }), ["カメラ", "動画", "地図"]);
  assert.deepEqual(normalizePhoneSkip({ apps: ["地図", "地図", "", 3] }), { apps: ["地図"] });
  assert.deepEqual([undefined, null, [], { apps: "x" }].map((x) => normalizePhoneSkip(x).apps), [[], [], [], []]);
});
