import { test } from "node:test";
import assert from "node:assert/strict";
import { ageDate, bucketDate, buildFuture, ageOn, isFutureFor, newestDone } from "../src/domain/future.ts";
import { normalizeBucketItem, normalizeLegacyItem } from "../src/domain/models.ts";

const people = [
  { id: "self", name: "自分", birthDate: "1990-05-01" },
  { id: "c1", name: "子A", birthDate: "2020-02-29" },
  { id: "c2", name: "子B" },
];

test("〇歳になる日：うるう日生まれは平年なら月末", () => {
  assert.equal(ageDate("c1", 10, people), "2030-02-28");
  assert.equal(ageDate("c1", 12, people), "2032-02-29");
  assert.equal(ageDate("c2", 10, people), undefined);
});

test("やりたいことの日付：年齢目標が先、なければ期限", () => {
  assert.equal(bucketDate({ target: { person: "c1", age: 10 }, deadline: "2027-01-01" }, people), "2030-02-28");
  assert.equal(bucketDate({ target: { person: "c2", age: 10 }, deadline: "2027-01-01" }, people), "2027-01-01");
  assert.equal(bucketDate({ deadline: "" }, people), undefined);
});

test("未来の年表：並び・できたものは出さない・過ぎた手紙は出さない", () => {
  const b = (id: string, extra: object) => normalizeBucketItem({ id, title: id, status: "want", checklist: [], ...extra }, "u");
  const entries = buildFuture(
    [b("someday", {}), b("camp", { target: { person: "c1", age: 10 }, people: ["self", "c1"] }), b("done", { status: "done", deadline: "2027-01-01" })],
    [
      normalizeLegacyItem({ id: "l1", title: "手紙", openDate: "2040-02-29", forPeople: ["c1"] }, "u"),
      normalizeLegacyItem({ id: "l2", title: "昔の", openDate: "2020-01-01" }, "u"),
    ],
    people,
    "2026-12-19",
  );
  const ids = entries.map((e) => e.id);
  assert.ok(!ids.includes("bucket-done"));
  assert.ok(!ids.includes("letter-l2"));
  assert.equal(ids[ids.length - 1], "bucket-someday");
  assert.ok(ids.indexOf("bucket-camp") < ids.indexOf("letter-l1"));
  assert.equal(entries.find((e) => e.id === "bucket-camp")?.note, "子Aが10歳になるまでに");
  assert.ok(isFutureFor(entries.find((e) => e.id === "bucket-camp")!, "c1"));
  assert.ok(!isFutureFor(entries.find((e) => e.id === "bucket-camp")!, "c2"));
});

test("新しい項目は古いデータに無くても読める・あれば残る", () => {
  const old = normalizeBucketItem({ id: "x", title: "x" }, "u");
  assert.equal(old.people, undefined);
  assert.equal(old.target, undefined);
  const neu = normalizeBucketItem({ id: "x", title: "x", people: ["self", 3], target: { person: "c1", age: "10" } }, "u");
  assert.deepEqual(neu.people, ["self"]);
  assert.deepEqual(neu.target, { person: "c1", age: 10 });
  assert.equal(ageOn("2020-02-29", "2026-12-19"), 6);
});

test("達成の一覧：日の新しい順、達成した日がわからないものは最後（目標の日では並べない）", () => {
  const b = (id: string, extra: object) => normalizeBucketItem({ id, title: id, status: "done", checklist: [], ...extra }, "u");
  const list = [b("unknown-old", { createdAt: 1, deadline: "2030-01-01" }), b("a", { doneDate: "2024-05-01" }), b("todo", { status: "want" }), b("unknown-new", { createdAt: 2 }), b("b", { doneDate: "2026-12-30" })];
  assert.deepEqual(newestDone(list).map((x) => x.id), ["b", "a", "unknown-new", "unknown-old"]);
  assert.equal(list[0].doneDate, undefined);
});
