import { test } from "node:test";
import assert from "node:assert/strict";
import { pickEntries, askDiary, todoCandidates } from "../src/domain/aiDiary.ts";
import type { DiaryEntry, TodoItem } from "../src/domain/models.ts";

const e = (date: string, text: string): DiaryEntry => ({ id: date, date, text, tags: [], source: "myme", createdAt: 1, updatedAt: 1 });
const list = [e("2023-05-01", "公園で自転車の練習"), e("2023-05-03", "ついに自転車に乗れた！"), e("2024-01-01", "初詣")];

test("日記に聞く：言葉で絞って古い順に", () => {
  const p = pickEntries(list, ["自転車", "乗れた"]);
  assert.deepEqual(p.map((x) => x.date), ["2023-05-01", "2023-05-03"]);
  assert.equal(pickEntries(list, ["自転車"], { maxChars: 30 }).length, 1);
  assert.equal(pickEntries(list, ["自転車"], { from: "2023-05-02" }).length, 1);
});

test("日記に聞く：2回聞いて、知らない日付は外す", async () => {
  const calls: string[] = [];
  const ask = async (parts: Array<{ text: string } | { inline_data: { mime_type: string; data: string } }>) => {
    calls.push("text" in parts[0] ? parts[0].text : "");
    return calls.length === 1 ? '{"keywords":["自転車"],"from":null,"to":null}' : '{"answer":"2023年5月3日に乗れたよ","dates":["2023-05-03","2099-01-01"]}';
  };
  const r = await askDiary(ask, "自転車に乗れたのいつ？", list, "2026-12-20");
  assert.equal(r.answer, "2023年5月3日に乗れたよ");
  assert.deepEqual(r.dates, ["2023-05-03"]);
  assert.equal(r.searched, 2);
  assert.ok(!calls[0].includes("初詣")); // 1回目には日記を送らない
});

test("やること候補：済んでないのと重ならない・期限は今日以降だけ", async () => {
  const ask = async () => '{"todos":[{"title":"おむつを買う","due":"2026-12-21"},{"title":"牛乳を買う","due":"2020-01-01"},{"title":"","due":null}]}';
  const existing: TodoItem[] = [{ id: "x", title: "牛乳を買う", createdAt: 1, doneAt: "2026-12-01" }];
  const r = await todoCandidates(ask, e("2026-12-20", "おむつ買わな"), "2026-12-20", existing);
  assert.deepEqual(r, [{ title: "おむつを買う", due: "2026-12-21" }, { title: "牛乳を買う" }]);
});
