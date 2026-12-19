import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTimeline, groupByYear, onThisDay, whoName } from "../src/domain/timeline.ts";
import type { GrowthLog, LifeLog } from "../src/domain/models.ts";

const life = (id: string, date: string): LifeLog => ({ id, userId: "u", date, title: id, tags: [], createdAt: 0 });
const growth = (id: string, date: string, content = "歩いた\n3歩"): GrowthLog => ({ id, childId: "c1", date, content, tags: [], createdAt: 0 });

test("年表：ライフログと子どもの記録が新しい順に1本になる", () => {
  const t = buildTimeline([life("a", "2020-05-01"), life("b", "2024-01-01")], [growth("g", "2022-03-03")]);
  assert.deepEqual(t.map((e) => e.id), ["b", "g", "a"]);
  const g = t.find((e) => e.id === "g")!;
  assert.equal(g.title, "歩いた");
  assert.equal(g.body, "3歩");
  assert.deepEqual(groupByYear(t).map((y) => y.year), ["2024", "2022", "2020"]);
});

test("この日：同じ月日の去年以前、無ければ前後3日", () => {
  const t = buildTimeline([life("a", "2020-12-19"), life("b", "2026-12-19"), life("c", "2021-12-21")], []);
  const r = onThisDay(t, "2026-12-19");
  assert.equal(r.exact, true);
  assert.deepEqual(r.entries.map((e) => e.id), ["a"]);
  const r2 = onThisDay(buildTimeline([life("c", "2021-12-21"), life("d", "2021-11-01")], []), "2026-12-19");
  assert.equal(r2.exact, false);
  assert.deepEqual(r2.entries.map((e) => e.id), ["c"]);
  // 年またぎ（12/31 と 1/1）
  const r3 = onThisDay(buildTimeline([life("e", "2023-01-01")], []), "2026-12-31");
  assert.deepEqual(r3.entries.map((e) => e.id), ["e"]);
});

test("一覧から外した人の記録も名前が出せる", () => {
  assert.equal(whoName("self", []), "自分");
  assert.equal(whoName("x", []), "（一覧にない人）");
});

import { fixedEvents, isRelated, upcomingEvents } from "../src/domain/timeline.ts";

test("目線：関係する人・名前が出てくる記録・誕生の印", () => {
  const people = [{ id: "self", name: "自分", birthDate: "1992-01-01" }, { id: "p", name: "花子", birthDate: "1993-05-05" }, { id: "c", name: "太郎", birthDate: "2020-02-29" }];
  const t = buildTimeline(
    [
      { id: "a", userId: "u", date: "2020-01-01", title: "引っ越し", tags: [], createdAt: 0 },
      { id: "b", userId: "u", date: "2021-01-01", title: "花子と旅行", tags: [], createdAt: 0 },
      { id: "d", userId: "u", date: "2022-01-01", title: "家族でキャンプ", tags: [], people: ["self", "p", "c"], createdAt: 0 },
    ],
    [growth("g", "2023-01-01")].map((g) => ({ ...g, childId: "c" })),
    fixedEvents(people, [{ id: "w", label: "結婚", date: "2018-06-01", people: ["self", "p"] }]),
  );
  const ids = (p: string) => t.filter((e) => isRelated(e, p, people)).map((e) => e.id).sort();
  assert.deepEqual(ids("self"), ["a", "annual-w", "b", "birth-self", "d"]);
  assert.deepEqual(ids("p"), ["annual-w", "b", "birth-p", "d"]);
  assert.deepEqual(ids("c"), ["birth-c", "d", "g"]);
});

test("これから来る日：誕生日の年齢・周年・うるう日", () => {
  const people = [{ id: "self", name: "自分", birthDate: "1992-12-25" }, { id: "c", name: "太郎", birthDate: "2020-02-29" }];
  const up = upcomingEvents(people, [{ id: "w", label: "結婚記念日", date: "2018-12-20", people: [] }], "2026-12-19", 30);
  assert.deepEqual(up.map((u) => [u.label, u.daysLeft, u.count]), [["結婚記念日", 1, 8], ["自分の誕生日", 6, 34]]);
  const leap = upcomingEvents(people, [], "2027-02-20", 30);
  assert.equal(leap[0].date, "2027-02-28");
  assert.equal(leap[0].count, 7);
});
