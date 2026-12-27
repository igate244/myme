import assert from "node:assert/strict";
import { test } from "node:test";
import { familyDates, familyWords, firstDayToRate, daySides, goodDays, mergeDayMarks, middleDays, normalizeDayMarks, normalizeDayRatings, oldWord, readDates, todoDates } from "../src/domain/dayRating.ts";
import type { DiaryEntry, FamilyMember } from "../src/domain/models.ts";
import type { Person } from "../src/domain/people.ts";

const T = "2026-12-27";
const Y = "2026-12-26";

test("5段階の頃の記録は、日付ごとの1〜5だけ通す", () => {
  assert.deepEqual(normalizeDayRatings({ [T]: 4, [Y]: 0, "2026-12-25": 6, "2026-12-24": 2.5, "2026-12-23": "3", x: 3 }), { [T]: 4 });
  assert.deepEqual([undefined, null, [1, 2], "x"].map(normalizeDayRatings), [{}, {}, {}, {}]);
});

test("1〜4：0は消した日の印。それより大きい値や小数は通さない", () => {
  assert.deepEqual(normalizeDayMarks({ [T]: 4, [Y]: 0, "2026-12-25": 5, "2026-12-24": 2.5, "2026-12-23": "3", x: 3 }), { [T]: 4, [Y]: 0 });
});

test("5段階の頃の分：5→4、4→3、2と1はそのまま。3は寄せずに押し直してもらう。元の記録は変えない", () => {
  const five = { d1: 5, d2: 4, d3: 3, d4: 2, d5: 1, d6: 5, d7: 3 };
  const marks = { d6: 1, d7: 3, d2: 0, d8: 4 };
  const days = mergeDayMarks(five, marks);
  assert.deepEqual(days, { d1: 4, d4: 2, d5: 1, d6: 1, d7: 3, d8: 4 });
  const middle = middleDays(five, marks);
  assert.deepEqual(middle, ["d3"]);
  assert.equal(five.d2, 4);
  const moods = { d1: 3, d3: 2, d9: 2 };
  assert.deepEqual(["d1", "d3", "d9", "d0"].map((d) => oldWord(d, days, middle, moods)), [null, "前は 3 / 5", "前の調子：ふつう", null]);
});

test("分析の2つのグループ：3・4と1・2。昔の調子は、いい・いまいちだけ入れて、ふつうは入れない。1〜4があればそちら", () => {
  assert.deepEqual(daySides({ a: 4, b: 3, c: 2, d: 1, e: 1 }, { e: 3, f: 3, g: 2, h: 1 }), { a: 2, b: 2, c: 1, d: 1, e: 1, f: 2, h: 1 });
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

test("3・4の日にあったこと：日数を分けて数える。1日も無かったことは出さない", () => {
  const ratings = Object.fromEntries(days.slice(0, 12).map((d, i) => [d, i < 5 ? 3 + (i % 2) : 2]));
  const g = goodDays(days, ratings, { family: new Set([...days.slice(0, 4), days[7], days[13]]), todo: todoDates([{ id: "t", title: "x", createdAt: 0, doneAt: days[0] }, { id: "u", title: "y", createdAt: 0 }]), read: readDates([]) });
  assert.deepEqual([g.rated, g.good, g.other, g.ready], [12, 5, 7, true]);
  assert.deepEqual(g.rows, [{ label: "家族と過ごした", good: 4, other: 1 }, { label: "ToDoが進んだ", good: 1, other: 0 }]);
});

test("10日分たまるまでと、どちらかが3日より少ないうちは出さない。読めていないものは行を出さない", () => {
  const all = (n: number, v: (i: number) => number) => Object.fromEntries(days.slice(0, n).map((d, i) => [d, v(i)]));
  assert.equal(goodDays(days, all(9, (i) => (i < 5 ? 4 : 2)), {}).ready, false);
  assert.equal(goodDays(days, all(14, (i) => (i < 12 ? 4 : 2)), {}).ready, false);
  assert.equal(goodDays(days, all(10, (i) => (i < 5 ? 4 : 2)), {}).ready, true);
  assert.deepEqual(goodDays(days, all(10, () => 4), { family: undefined }).rows, []);
  assert.equal(goodDays([], {}, {}).rated, 0);
});
