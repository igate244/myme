// スマホの使用時間（中継アプリ1.7〜が送る形の読み取り）。数字は作りもの
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeBodyDayPlain } from "../src/domain/body.ts";
import { normalizePhoneDay, phoneAverage, phoneBeforeBed, phoneChartTop, phoneUntil, useText } from "../src/domain/phone.ts";

const at = (s: string): number => new Date(s).getTime();

test("中継アプリの形を読む：分にする、長い順、壊れたものは飛ばす", () => {
  const p = normalizePhoneDay("2026-12-26", { totalSec: 11520, untilMs: at("2026-12-27T00:00:00"), apps: JSON.stringify([{ n: "短い", s: 90 }, { n: "長い", s: 3600 }, { n: "", s: 500 }, { n: "数字なし" }, null, { n: "20秒", s: 20 }]) });
  assert.equal(p.totalMin, 192);
  assert.deepEqual(p.apps, [{ name: "長い", min: 60 }, { name: "短い", min: 2 }]);
  assert.equal(p.bedMin, null);
  for (const raw of [undefined, {}, { totalSec: "x", apps: "{" }, { totalSec: -5, apps: "{}" }]) {
    const x = normalizePhoneDay("2026-12-26", raw as Record<string, unknown> | undefined);
    assert.equal(x.totalMin, null);
    assert.deepEqual(x.apps, []);
  }
  assert.equal(normalizePhoneDay("2026-12-26", { totalSec: 0 }).totalMin, 0);
});

test("途中までの日は、いつまでの分かを出す", () => {
  const p = (untilMs: number) => phoneUntil(normalizePhoneDay("2026-12-26", { totalSec: 60, untilMs }));
  assert.equal(p(at("2026-12-26T18:20:00")), "18:20 までの分");
  assert.equal(p(at("2026-12-27T00:00:00")), "");
  assert.equal(phoneUntil(normalizePhoneDay("2026-12-26", {})), "");
});

test("寝る前1時間は、今の睡眠の記録と寝た時刻が合うときだけ。0分も出す", () => {
  const day = normalizeBodyDayPlain("2026-12-26", { sleepMin: 420, sleepStartMs: at("2026-12-25T22:40:00") });
  const p = (bedSec: number | undefined, bedAt: string) => normalizePhoneDay("2026-12-26", { bedSec, bedAtMs: at(bedAt) });
  assert.equal(phoneBeforeBed(day, p(1500, "2026-12-25T22:40:00")), 25);
  assert.equal(phoneBeforeBed(day, p(0, "2026-12-25T22:42:00")), 0);
  assert.equal(phoneBeforeBed(day, p(1500, "2026-12-25T21:00:00")), null);
  assert.equal(phoneBeforeBed(day, p(undefined, "2026-12-25T22:40:00")), null);
  assert.equal(phoneBeforeBed(normalizeBodyDayPlain("2026-12-26", {}), p(1500, "2026-12-25T22:40:00")), null);
  assert.equal(phoneBeforeBed(day, undefined), null);
});

test("時間の書き方", () => {
  assert.deepEqual([0, 45, 60, 192].map(useText), ["0分", "45分", "1時間", "3時間12分"]);
});

test("平均は、1日分そろった日だけ。途中までの日・記録の無い日は数えない", () => {
  const d = (date: string, totalSec: number | undefined, untilMs: number) => normalizePhoneDay(date, { totalSec, untilMs });
  const full = d("2026-12-25", 7200, at("2026-12-26T00:00:00"));
  assert.deepEqual(phoneAverage([undefined, full, d("2026-12-24", 3600, at("2026-12-25T00:00:00")), d("2026-12-23", undefined, at("2026-12-24T00:00:00")), d("2026-12-26", 60, at("2026-12-26T08:00:00"))]), { days: 2, min: 90 });
  assert.equal(phoneAverage([d("2026-12-26", 60, at("2026-12-26T08:00:00")), undefined]), null);
});

test("棒グラフの上の目もりは、半分にしても切りのいい時間", () => {
  assert.deepEqual([0, 120, 121, 240, 241, 700].map(phoneChartTop), [120, 120, 240, 240, 360, 720]);
});
