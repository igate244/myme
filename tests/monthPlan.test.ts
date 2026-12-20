import { test } from "node:test";
import assert from "node:assert/strict";
import { targetMonth, pastSameMonth, planMonth, normalizeMonthPlan } from "../src/domain/monthPlan.ts";
import { hashText } from "../src/domain/diaryIndex.ts";
import type { DiaryEntry } from "../src/domain/models.ts";

const entry = (id: string, date: string, text: string): DiaryEntry => ({ id, date, text, tags: [], source: "myme", createdAt: 0, updatedAt: 0 }) as DiaryEntry;

test("対象の月：10日までは今月、それより後は来月", () => {
  assert.equal(targetMonth("2026-12-05"), "2026-12");
  assert.equal(targetMonth("2026-12-20"), "2027-01");
  assert.equal(targetMonth("2026-03-11"), "2026-04");
});

test("過去の同じ月：要約があれば要約、今年以降は入れない", () => {
  const es = [entry("a", "2024-01-03", "初詣に行った長い日記"), entry("b", "2025-01-10", "雪が降った日の日記です"), entry("c", "2025-02-01", "2月の日記"), entry("d", "2027-01-01", "未来")];
  const idx = { a: { d: "2024-01-03", s: "初詣", p: [], t: "", x: hashText(es[0].text) } };
  const lines = pastSameMonth("2027-01", es, idx, { "2025-01-10": "調子：いまいち" });
  assert.deepEqual(lines, ["[2024-01-03] 初詣", "[2025-01-10] 雪が降った日の日記です｜調子：いまいち"]);
});

test("作戦会議：提案を読み、変な日付は捨てる", async () => {
  const ask = async (): Promise<string> =>
    JSON.stringify({ outlook: "忙しい月", points: ["毎年寒い"], proposals: [{ kind: "todo", title: "灯油を買う", due: "2027-01-05", why: "寒い" }, { kind: "bucket", title: "旅行", due: "そのうち" }, { title: "" }] });
  const p = await planMonth(ask, { month: "2027-01", today: "2026-12-20", past: [], future: [], todos: [{ id: "t", title: "ゴミ", createdAt: 0, repeat: { kind: "week", days: [1] } }] });
  assert.equal(p.outlook, "忙しい月");
  assert.equal(p.proposals.length, 2);
  assert.equal(p.proposals[0].due, "2027-01-05");
  assert.equal(p.proposals[1].kind, "bucket");
  assert.equal(p.proposals[1].due, undefined);
  assert.deepEqual(normalizeMonthPlan(JSON.parse(JSON.stringify({ ...p, proposals: [{ ...p.proposals[0], added: true }] })))?.proposals[0].added, true);
  assert.equal(normalizeMonthPlan({}), null);
});
