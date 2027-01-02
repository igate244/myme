// 「○年前のきょう」と「くらべる」。作りものの記録だけ
import assert from "node:assert/strict";
import { test } from "node:test";
import type { GrowthLog } from "../src/domain/models";
import type { Work } from "../src/domain/growth";
import { firstGrade, lookBack, lookBackLabel, sameGrades, tagGrades } from "../src/domain/lookBack";

const shot = { ref: "a|b", w: 4, h: 3 };
const W = (id: string, childId: string, at: string | number, more: Partial<Work> = {}): Work => ({ id, childId, ...(typeof at === "string" ? { date: at } : { nendo: at }), kind: "art", photos: [shot], createdAt: 1, ...more });
const G = (id: string, childId: string, date: string, more: Partial<GrowthLog> = {}): GrowthLog => ({ id, childId, date, content: `できごと ${id}`, tags: ["daily"], createdAt: 1, ...more }) as GrowthLog;
const kids = [{ id: "a", name: "花子", birthDate: "2017-10-10" }, { id: "b", name: "太郎", birthDate: "2021-08-15" }, { id: "c", name: "桃", birthDate: "2025-01-10" }];
const got = (list: ReturnType<typeof lookBack>): string[] => list.map((b) => `${b.work.id}:${lookBackLabel(b)}`);

test("同じ月日の、前の年のもの。写真のあるもの・古い年が先。ことしの分と、日付の分からないものは出さない", () => {
  const logs = [G("g1", "a", "2021-01-02"), G("g2", "a", "2027-01-02"), G("g3", "b", "2026-01-03")];
  const works = [W("w1", "b", "2024-01-02"), W("w2", "a", "2023-01-02"), W("w3", "a", 2023), W("w4", "a", "2026-07-01")];
  assert.deepEqual(got(lookBack(logs, works, "2027-01-02", null)), ["w2:4年前のきょう", "w1:3年前のきょう", "log-g1:6年前のきょう"]);
  assert.deepEqual(got(lookBack(logs, works, "2027-01-02", "b")), ["w1:3年前のきょう"]);
});
test("ちょうどの日に無ければ、前後3日を「今ごろ」で。年をまたいでも数えまちがえない。無ければ何も出さない", () => {
  assert.deepEqual(got(lookBack([G("g", "a", "2025-12-30")], [], "2027-01-02", null)), ["log-g:1年前の今ごろ"]);
  assert.deepEqual(got(lookBack([G("g", "a", "2026-01-02")], [], "2027-12-31", null)), ["log-g:2年前の今ごろ"]);
  assert.deepEqual(got(lookBack([G("g", "a", "2026-12-31")], [], "2027-01-02", null)), [], "3日前の記録を1年前と言わない");
  assert.deepEqual(got(lookBack([G("g", "a", "2025-12-29")], [], "2027-01-02", null)), []);
  assert.deepEqual(got(lookBack([], [], "2027-01-02", null)), []);
});
test("2/29 の記録は、うるう年でない年は 2/28 に。うるう年は 2/29 に", () => {
  const logs = [G("g", "a", "2024-02-29")];
  assert.deepEqual(got(lookBack(logs, [], "2027-02-28", null)), ["log-g:3年前のきょう"]);
  assert.deepEqual(got(lookBack(logs, [], "2028-02-29", null)), ["log-g:4年前のきょう"]);
  assert.deepEqual(got(lookBack(logs, [], "2028-02-28", null)), ["log-g:4年前の今ごろ"]);
});
test("くらべる：2人以上が通った学年だけ、小さいほうから。日付の分からない作品も、写真のない文も入る", () => {
  const works = [W("a5", "a", 2022), W("b5", "b", "2026-10-01"), W("ab", "a", "2026-09-01", { childIds: ["a", "b"] })];
  const logs = [G("b5g", "b", "2026-11-01", { tags: ["skill"] }), G("c1", "c", "2026-06-01"), G("b1", "b", "2023-05-01"), G("a8", "a", "2026-05-01")];
  const rows = sameGrades(kids, logs, works, "2027-01-02");
  assert.deepEqual(rows.map((r) => r.label), ["1歳児", "年中"], JSON.stringify(rows.map((r) => r.label)));
  assert.deepEqual(rows[1].columns.map((c) => [c.child, c.nendo, c.works.map((w) => w.id)]), [["a", 2022, ["a5"]], ["b", 2026, ["log-b5g", "b5", "ab"]]]);
  assert.deepEqual(rows[0].columns.map((c) => [c.child, c.works.length]), [["a", 0], ["b", 1], ["c", 1]], "記録の無い子の列も出す");
  assert.equal(firstGrade(rows, "2027-01-02", kids), "1歳児", "いちばん下の子の今の学年");
  assert.deepEqual(tagGrades(rows, "skill")[1].columns.map((c) => c.works.map((w) => w.id)), [[], ["log-b5g"]]);
  assert.equal(tagGrades(rows, null), rows);
});
test("くらべる：下の子の学年にまだ無ければ、2人に記録がある学年。1人だけ・誕生日が分からない子は数えない", () => {
  const two = [W("a5", "a", 2022), W("b5", "b", "2026-10-01")];
  assert.equal(firstGrade(sameGrades(kids, [], two, "2027-01-02"), "2027-01-02", kids), "年中");
  assert.deepEqual(sameGrades(kids.slice(0, 1), [], two, "2027-01-02"), []);
  assert.deepEqual(sameGrades([kids[0], { id: "x", name: "みどり" }], [], [W("x", "x", 2022), two[0]], "2027-01-02"), []);
  assert.equal(firstGrade([], "2027-01-02", kids), null);
});
