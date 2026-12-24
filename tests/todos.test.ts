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

test("バックアップ：やることがあれば読み、無い古いファイルなら載せない（今のを残す）", async () => {
  const { parseBackup } = await import("../src/domain/backup.ts");
  const base = { lifeLog: [{ id: "l", title: "t", date: "2026-01-01" }] };
  assert.equal(parseBackup("u", base).settings.has("todos"), false);
  assert.deepEqual(parseBackup("u", { ...base, todos: [{ id: "1", title: "おむつ", createdAt: 1 }] }).settings.get("todos"), [{ id: "1", title: "おむつ", createdAt: 1 }]);
});

test("くり返し：次の回の日付", async () => {
  const { firstOnOrAfter, nextDue, repeatLabel } = await import("../src/domain/todos.ts");
  // 2026-12-17 木曜
  assert.equal(firstOnOrAfter({ kind: "week", days: [1, 4] }, "2026-12-18"), "2026-12-21");
  assert.equal(firstOnOrAfter({ kind: "month", day: 31 }, "2027-02-01"), "2027-02-28");
  assert.equal(firstOnOrAfter({ kind: "year", md: "02-29" }, "2027-01-01"), "2027-02-28");
  // 早めに済ませた → 期限の次の回。遅れて済ませた → 今日より後の回
  assert.equal(nextDue({ kind: "month", day: 25 }, "2026-12-25", "2026-12-20"), "2027-01-25");
  assert.equal(nextDue({ kind: "month", day: 25 }, "2026-10-25", "2026-12-20"), "2026-12-25");
  assert.equal(repeatLabel({ kind: "week", days: [1, 4] }), "毎週 月・木");
  assert.equal(repeatLabel({ kind: "month", day: 31 }), "毎月 末日");
});

test("くり返し：済みにすると次の回が足され、取り消すと消える", async () => {
  const { completeTodo, uncompleteTodo } = await import("../src/domain/todos.ts");
  const start = [{ id: "a", title: "習い事", due: "2026-12-17", repeat: { kind: "week" as const, days: [4] }, createdAt: 0 }];
  const done = completeTodo(start, "a", "2026-12-17", () => "b");
  assert.equal(done.length, 2);
  assert.equal(done[0].doneAt, "2026-12-17");
  assert.equal(done[1].due, "2026-12-24");
  const back = uncompleteTodo(done, "a");
  assert.equal(back.length, 1);
  assert.equal(back[0].doneAt, undefined);
  assert.equal(back[0].nextId, undefined);
  // 読み込み
  const r = normalizeTodos([{ id: "x", title: "振込", due: "2026-12-25", repeat: { kind: "month", day: 25 }, createdAt: 1 }, { id: "y", title: "z", repeat: { kind: "week", days: [9] } }]);
  assert.deepEqual(r[0].repeat, { kind: "month", day: 25 });
  assert.equal(r[1].repeat, undefined);
});

test("重要：同じ見出しの中で上に、くり返しの次の回にも引き継ぐ", async () => {
  const { groupTodos, completeTodo } = await import("../src/domain/todos.ts");
  const { normalizeTodos } = await import("../src/domain/models.ts");
  const list = normalizeTodos([
    { id: "a", title: "ふつう", due: "2026-12-20", createdAt: 1 },
    { id: "b", title: "重要", due: "2026-12-20", createdAt: 2, important: true },
    { id: "c", title: "x", createdAt: 3, important: "yes" },
  ]);
  assert.equal(list[2].important, undefined);
  const today = groupTodos(list, "2026-12-20").find((g) => g.key === "today")!;
  assert.deepEqual(today.items.map((t) => t.id), ["b", "a"]);
  const rep = normalizeTodos([{ id: "r", title: "r", due: "2026-12-20", createdAt: 1, important: true, repeat: { kind: "week", days: [0] } }]);
  const after = completeTodo(rep, "r", "2026-12-20", () => "n");
  assert.equal(after.find((t) => t.id === "n")?.important, true);
});
