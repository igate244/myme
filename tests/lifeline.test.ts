import { test } from "node:test";
import assert from "node:assert/strict";
import { schoolEntryYear, gradeIn, milestonesIn, buildLifeline } from "../src/domain/lifeline.ts";
import type { FutureEntry } from "../src/domain/future.ts";

test("学年：4/2〜翌4/1生まれが同じ学年", () => {
  assert.equal(schoolEntryYear("2018-05-10"), 2025);
  assert.equal(schoolEntryYear("2019-04-01"), 2025);
  assert.equal(schoolEntryYear("2019-04-02"), 2026);
  assert.equal(gradeIn("2018-05-10", 2025), "小1");
  assert.equal(gradeIn("2018-05-10", 2031), "中1");
  assert.equal(gradeIn("2018-05-10", 2036), "高3");
  assert.equal(gradeIn("2018-05-10", 2024), undefined);
});

test("節目：子どもは入学・成人式、大人は40歳・還暦", () => {
  const child = { id: "c", name: "子", birthDate: "2018-05-10", role: "child" };
  assert.deepEqual(milestonesIn(child, 2031).map((m) => m.label), ["中学校入学"]);
  assert.deepEqual(milestonesIn(child, 2039).map((m) => m.label), ["成人式"]);
  const me = { id: "self", name: "自分", birthDate: "1992-03-01", role: "self" };
  assert.deepEqual(milestonesIn(me, 2032).map((m) => m.label), ["40歳"]);
  assert.deepEqual(milestonesIn(me, 2052).map((m) => m.label), ["還暦"]);
  assert.deepEqual(milestonesIn(me, 2033), []);
});

test("列：やりたいことをその年に、日付なしは「いつか」", () => {
  const people = [{ id: "self", name: "自分", birthDate: "1992-03-01", role: "self" }];
  const e = (id: string, date?: string): FutureEntry => ({ kind: "bucket", id, date, title: id, people: [] });
  const cols = buildLifeline(people, [e("a", "2028-08-01"), e("b"), e("far", "2050-01-01"), { kind: "birthday", id: "x", date: "2027-01-01", title: "誕生日", people: [] }], 2026, 5);
  assert.equal(cols[0].year, 2026);
  assert.equal(cols[0].rows[0].age, 34);
  assert.deepEqual(cols.find((c) => c.year === 2028)?.items.map((i) => i.id), ["a"]);
  assert.equal(cols[cols.length - 2].year, 2050); // 置いたものの年まで伸びる
  assert.equal(cols[cols.length - 1].key, "someday");
  assert.ok(!cols.some((c) => c.items.some((i) => i.kind === "birthday")));
});
