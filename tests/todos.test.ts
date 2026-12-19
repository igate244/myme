import { test } from "node:test";
import assert from "node:assert/strict";
import { groupTodos, recentDone, dueNow, dueLabel, weekend, addDays, endOfMonth } from "../src/domain/todos.ts";
import { normalizeTodos } from "../src/domain/models.ts";

// 2026-12-17 は木曜
const today = "2026-12-17";
const t = (id: string, due?: string, doneAt?: string, createdAt = 0) => ({ id, title: id, due, doneAt, createdAt });

test("やること：期限ごとのまとまり", () => {
  const groups = groupTodos([t("a"), t("b", "2026-12-16"), t("c", today), t("d", "2026-12-18"), t("e", "2026-12-20"), t("m", "2026-12-31"), t("f", "2027-01-02"), t("g", today, today)], today);
  assert.deepEqual(groups.map((g) => [g.key, g.items.map((i) => i.id)]), [
    ["overdue", ["b"]], ["today", ["c"]], ["tomorrow", ["d"]], ["week", ["e"]], ["month", ["m"]], ["later", ["f"]], ["anytime", ["a"]],
  ]);
  assert.equal(endOfMonth("2027-02-10"), "2027-02-28");
});

test("やること：今週末・済んだもの・今日までの分・表示", () => {
  assert.equal(weekend(today), "2026-12-19");
  assert.equal(weekend("2026-12-20"), "2026-12-20");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  const list = [t("old", undefined, "2026-11-01"), t("new", undefined, "2026-12-16"), t("x", "2026-12-10"), t("y", "2026-12-25")];
  assert.deepEqual(recentDone(list, today).map((i) => i.id), ["new"]);
  assert.deepEqual(dueNow(list, today).map((i) => i.id), ["x"]);
  assert.equal(dueLabel(today, today), "今日");
  assert.equal(dueLabel("2026-12-19", today), "土曜");
  assert.equal(dueLabel("2026-12-25", today), "12/25");
  assert.equal(dueLabel("2027-01-03", today), "2027/1/3");
});

test("やること：読み込み時に壊れた行は落とす", () => {
  const r = normalizeTodos([{ id: "1", title: "おむつ", due: "2026-12-20", createdAt: 5 }, { id: "2" }, { id: "3", title: "x", due: "あした" }, "bad"]);
  assert.deepEqual(r, [{ id: "1", title: "おむつ", due: "2026-12-20", createdAt: 5 }, { id: "3", title: "x", createdAt: 0 }]);
});

test("バックアップ：やることがあれば読み、無い古いファイルなら今のを残す（null）", async () => {
  const { parseBackup } = await import("../src/domain/backup.ts");
  const base = { lifeLog: [{ id: "l", title: "t", date: "2026-01-01" }] };
  assert.equal(parseBackup("u", base).todos, null);
  assert.deepEqual(parseBackup("u", { ...base, todos: [{ id: "1", title: "おむつ", createdAt: 1 }] }).todos, [{ id: "1", title: "おむつ", createdAt: 1 }]);
});
