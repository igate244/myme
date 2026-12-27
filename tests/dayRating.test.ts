import assert from "node:assert/strict";
import { test } from "node:test";
import { familyDates, familyWords, firstDayToRate, goodDays, normalizeDayRatings, readDates, todoDates } from "../src/domain/dayRating.ts";
import type { DiaryEntry, FamilyMember } from "../src/domain/models.ts";
import type { Person } from "../src/domain/people.ts";

const T = "2026-12-27";
const Y = "2026-12-26";

test("満足度は、日付ごとの1〜5だけ通す", () => {
  assert.deepEqual(normalizeDayRatings({ [T]: 4, [Y]: 0, "2026-12-25": 6, "2026-12-24": 2.5, "2026-12-23": "3", x: 3 }), { [T]: 4 });
  assert.deepEqual([undefined, null, [1, 2], "x"].map(normalizeDayRatings), [{}, {}, {}, {}]);
});

test("ホームで先に出す日：夜は今日、付け忘れた翌朝は昨日。昨日があれば昼までは出さない", () => {
  assert.equal(firstDayToRate({}, T, 21), "today");
  assert.equal(firstDayToRate({ [Y]: 3 }, T, 18), "today");
  assert.equal(firstDayToRate({}, T, 6), "yesterday");
  assert.equal(firstDayToRate({ [Y]: 3 }, T, 6), null);
  assert.equal(firstDayToRate({ [Y]: 3, [T]: 4 }, T, 12), "today");
  assert.equal(firstDayToRate({ "2026-12-31": 3 }, "2027-01-01", 6), null); // 年をまたぐ
});

const entry = (date: string, text: string): DiaryEntry => ({ id: date, date, text, tags: [], source: "myme", createdAt: 0, updatedAt: 0 });
const member = (name: string, role: FamilyMember["role"]): FamilyMember => ({ id: name, name, order: 0, role });

test("家族の日：名前・縮めた呼び方・人のページの呼び方。友人や会社の人では数えない", () => {
  const people = [{ id: "p", name: "山田 花子", givenName: "花子", nickname: "はなたん", category: "family" }, { id: "q", name: "鈴木 花子", givenName: "花子", nickname: "すずさん", category: "work" }] as Person[];
  const words = familyWords([member("花子", "child"), member("太郎", undefined), member("次郎", "other")], people);
  const on = familyDates([entry("d1", "花ちゃんと公園"), entry("d2", "はなたんの発表会"), entry("d3", "太郎とサッカー"), entry("d4", "次郎さんと会った"), entry("d5", "すずさんと打ち合わせ"), entry("d6", "家族で外食"), entry("d7", "")], words);
  assert.deepEqual([...on], ["d1", "d2", "d3", "d6"]);
});

const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);

test("満足度が4以上の日にあったこと：日数を分けて数える。1日も無かったことは出さない", () => {
  const ratings = Object.fromEntries(days.slice(0, 12).map((d, i) => [d, i < 5 ? 4 + (i % 2) : 3]));
  const g = goodDays(days, ratings, { family: new Set([...days.slice(0, 4), days[7], days[13]]), todo: todoDates([{ id: "t", title: "x", createdAt: 0, doneAt: days[0] }, { id: "u", title: "y", createdAt: 0 }]), read: readDates([]) });
  assert.deepEqual([g.rated, g.good, g.other, g.ready], [12, 5, 7, true]);
  assert.deepEqual(g.rows, [{ label: "家族と過ごした", good: 4, other: 1 }, { label: "ToDoが進んだ", good: 1, other: 0 }]);
});

test("10日分たまるまでと、どちらかが3日より少ないうちは出さない。読めていないものは行を出さない", () => {
  const all = (n: number, v: (i: number) => number) => Object.fromEntries(days.slice(0, n).map((d, i) => [d, v(i)]));
  assert.equal(goodDays(days, all(9, (i) => (i < 5 ? 5 : 2)), {}).ready, false);
  assert.equal(goodDays(days, all(14, (i) => (i < 12 ? 5 : 2)), {}).ready, false);
  assert.equal(goodDays(days, all(10, (i) => (i < 5 ? 5 : 2)), {}).ready, true);
  assert.deepEqual(goodDays(days, all(10, () => 5), { family: undefined }).rows, []);
  assert.equal(goodDays([], {}, {}).rated, 0);
});
