import assert from "node:assert/strict";
import { test } from "node:test";
import { shiftDate } from "../src/domain/body.ts";
import { normalizePhoneSkip } from "../src/domain/appKind.ts";
import { conditionNote, conditionsOf, type ConditionKey } from "../src/domain/condition.ts";
import { normalizePhoneDay, type PhoneMap } from "../src/domain/phone.ts";
import type { SleepScore } from "../src/domain/sleepScore.ts";

const D = "2026-12-20";
const ms = (date: string, h: number, m = 0): number => {
  const [y, mo, d] = date.split("-").map(Number);
  return new Date(y, mo - 1, d, h, m).getTime();
};
/** その日の使用時間（分）。apps が無ければ全部むだなアプリ。until が無ければ1日分そろっている */
const used = (date: string, min: number, x: { until?: number; apps?: Record<string, number> } = {}) =>
  normalizePhoneDay(date, { totalSec: min * 60, untilMs: x.until === undefined ? ms(shiftDate(date, 1), 0) : ms(date, x.until, 20), apps: JSON.stringify(Object.entries(x.apps ?? { YouTube: min }).map(([n, m]) => ({ n, s: m * 60 }))) });
const phoneOf = (min: number, x: Parameters<typeof used>[2] = {}): PhoneMap => ({ [D]: used(D, min, x) });
const GOAL = { sleepMin: 450, phoneMin: 165, phoneOffMin: 165 };
const sleep = (total: number | null): Record<string, SleepScore> => ({ [D]: { total, items: [], got: 0, cover: 100 } });
const one = (rating: number, total: number | null, phone: PhoneMap, skip = normalizePhoneSkip(null)) => conditionsOf({ [D]: rating }, total === null ? {} : sleep(total), phone, skip, GOAL)[D];
const got = (c: ReturnType<typeof one>, key: ConditionKey): number | null => c.items.find((i) => i.key === key)?.got ?? null;

test("絵のとおり：並25・睡眠68点で27・スマホが目標より短くて20 → 72", () => {
  const c = one(2, 68, phoneOf(125));
  assert.deepEqual(c.items.map((i) => i.got), [25, 27, 20]);
  assert.deepEqual([c.total, c.cover, c.open], [72, 100, false]);
  assert.equal(c.items[2].note, "むだ 2:05　目標より40分短い");
  assert.equal(conditionNote(c), null);
});

test("はし：いちばん良い日は100、体調だけでは決まらない", () => {
  assert.equal(one(3, 100, phoneOf(60)).total, 100);
  assert.equal(one(1, 0, phoneOf(600)).total, 10);
});

test("体調を付けていない日は出さない。おかしな値も入れない", () => {
  assert.deepEqual(conditionsOf({}, sleep(80), phoneOf(120)), {});
  assert.deepEqual(conditionsOf({ [D]: 9 }, sleep(80), phoneOf(120)), {});
});

test("スマホ：目標までは満点、2時間超えで0点。目標を変えると前の日の点も変わる", () => {
  const p = (min: number) => got(one(2, 70, phoneOf(min)), "phone");
  assert.deepEqual([p(0), p(165), p(195), p(225), p(285), p(500)], [20, 20, 15, 10, 0, 0]);
  assert.match(one(2, 70, phoneOf(165)).items[2].note, /目標ちょうど/);
  assert.match(one(2, 70, phoneOf(240)).items[2].note, /目標より1時間15分長い/);
  assert.equal(conditionsOf({ [D]: 2 }, sleep(70), phoneOf(165), undefined, { ...GOAL, phoneOffMin: 105 })[D].items[2].got, 10);
});

test("記録が欠けた日：残りの割合で出す。体調だけの日は点を出さない", () => {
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

test("途中までの今日：18時すぎの分から入れて、途中の印を付ける", () => {
  const noon = one(2, 68, phoneOf(30, { until: 12 }));
  assert.deepEqual([got(noon, "phone"), noon.open, noon.total], [null, true, 65]);
  assert.match(noon.items[2].note, /12:20 までの分/);
  const night = one(2, 68, phoneOf(125, { until: 20 }));
  assert.deepEqual([got(night, "phone"), night.open, night.total], [20, true, 72]);
  assert.equal(night.items[2].note, "20:20 までの分 むだ 2:05　目標 2:45");
});

test("スマホ：平日と土日で、その日の目標とくらべる", () => {
  const goals = { sleepMin: 450, phoneMin: 180, phoneOffMin: 300 };
  const c = conditionsOf({ "2026-12-25": 2, "2026-12-26": 2 }, {}, { "2026-12-25": used("2026-12-25", 240), "2026-12-26": used("2026-12-26", 240) }, undefined, goals);
  assert.deepEqual([c["2026-12-25"].items[2].got, c["2026-12-26"].items[2].got], [10, 20]);
});

test("スマホは「むだ」の時間だけを、目標とくらべる", () => {
  const day = phoneOf(400, { apps: { YouTube: 100, 地図: 180, ChatGPT: 90 } });
  assert.equal(one(2, 68, day).items[2].note, "むだ 1:40　目標より1時間5分短い");
  assert.equal(got(one(2, 68, day, normalizePhoneSkip({ waste: ["地図"] })), "phone"), 1);
  assert.equal(got(one(2, 68, day, normalizePhoneSkip({ apps: ["YouTube"] })), "phone"), 20);
  const noNames = { [D]: { ...used(D, 200), apps: [] } };
  assert.deepEqual([got(one(2, 68, noNames), "phone"), one(2, 68, noNames).items[2].note], [null, "使用時間の記録なし"]);
});
