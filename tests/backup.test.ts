// バックアップの読み取り（端末内 DB とクラウドの両方で使う）
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBackup } from "../src/domain/backup.ts";

const rows = (p: ReturnType<typeof parseBackup>, table: Parameters<typeof p.tables.get>[0]) => [...(p.tables.get(table)?.values() ?? [])];

test("旧形式の手紙（宛先ごとの letters）も1通ずつに広げ、持ち主を今のログインにする", () => {
  const p = parseBackup("me", {
    profile: { id: "old", name: "たろう" },
    lifeLog: [{ id: "a", date: "2020-01-01", title: "転職", userId: "old" }],
    legacies: [{ targetName: "娘", letters: [{ id: "l1", title: "手紙1", content: "…" }, { title: "手紙2", content: "…" }] }],
  });
  assert.equal(rows(p, "lifeLogs")[0].userId, "me");
  const letters = rows(p, "legacies");
  assert.equal(letters.length, 2);
  assert.equal(letters[0].forWho, "娘");
  assert.ok(letters[1].id);
  assert.equal((p.settings.get("profile") as { name: string; id: string }).name, "たろう");
  assert.equal((p.settings.get("profile") as { name: string; id: string }).id, "me");
});

test("入っていないものは載らない（今のを消さない）。空の一覧は空として読む", () => {
  const p = parseBackup("me", { lifeLog: [{ id: "a", date: "2020-01-01", title: "x" }], favorites: [], favoriteGenres: [] });
  assert.equal(p.tables.has("diaryMonths"), false);
  assert.equal(p.settings.has("truthFields"), false);
  assert.equal(p.tables.get("favorites")?.size, 0);
  assert.deepEqual(p.settings.get("favoriteGenres"), []);
});

test("中身が何も無いファイルは弾く（記録を空で上書きしない）", () => {
  assert.throws(() => parseBackup("me", { lifeLog: [] }));
  assert.throws(() => parseBackup("me", null));
});
