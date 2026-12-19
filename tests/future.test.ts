import { test } from "node:test";
import assert from "node:assert/strict";
import { ageDate, bucketDate, buildFuture, groupFuture, addMonths, ageOn, isFutureFor } from "../src/domain/future.ts";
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
  const entries = buildFuture({
    buckets: [b("someday", {}), b("camp", { target: { person: "c1", age: 10 }, people: ["self", "c1"] }), b("done", { status: "done", deadline: "2027-01-01" })],
    letters: [
      normalizeLegacyItem({ id: "l1", title: "手紙", openDate: "2040-02-29", forPeople: ["c1"] }, "u"),
      normalizeLegacyItem({ id: "l2", title: "昔の", openDate: "2020-01-01" }, "u"),
    ],
    people,
    annual: [],
    today: "2026-12-19",
    reviewedAt: "2026-12-01",
  });
  const ids = entries.map((e) => e.id);
  assert.ok(!ids.includes("bucket-done"));
  assert.ok(!ids.includes("letter-l2"));
  assert.equal(ids[ids.length - 1], "bucket-someday");
  assert.ok(ids.indexOf("review") < ids.indexOf("bucket-camp"));
  assert.ok(ids.indexOf("bucket-camp") < ids.indexOf("letter-l1"));
  assert.equal(entries.find((e) => e.id === "review")?.date, "2027-06-01");
  assert.equal(entries.find((e) => e.id === "bucket-camp")?.note, "子Aが10歳になるまでに");
  const groups = groupFuture(entries, "2026-12-19").map((g) => g.label);
  assert.equal(groups[groups.length - 1], "いつか");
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
  assert.equal(addMonths("2026-08-31", 6), "2027-02-28");
  assert.equal(ageOn("2020-02-29", "2026-12-19"), 6);
});
