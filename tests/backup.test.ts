// バックアップの読み取り（端末内 DB とクラウドの両方で使う）
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBackup } from "../src/domain/backup.ts";

test("旧形式の手紙（宛先ごとの letters）も1通ずつに広げ、持ち主を今のログインにする", () => {
  const p = parseBackup("me", {
    profile: { id: "old", name: "つよし" },
    lifeLog: [{ id: "a", date: "2020-01-01", title: "転職", userId: "old" }],
    legacies: [{ targetName: "娘", letters: [{ id: "l1", title: "手紙1", content: "…" }, { title: "手紙2", content: "…" }] }],
  });
  assert.equal(p.lifeLog[0].userId, "me");
  assert.equal(p.legacies.length, 2);
  assert.equal(p.legacies[0].forWho, "娘");
  assert.ok(p.legacies[1].id);
  assert.equal(p.profile?.name, "つよし");
});

test("好きなもの・設定が入っていない古いバックアップは null（今のを消さない）", () => {
  const p = parseBackup("me", { lifeLog: [{ id: "a", date: "2020-01-01", title: "x" }] });
  assert.equal(p.favorites, null);
  assert.equal(p.favoriteGenres, null);
  assert.equal(p.truthFields, null);
});

test("好きなものが入っているバックアップは読み取る", () => {
  const p = parseBackup("me", { favorites: [{ id: "f", title: "ONE PIECE", genreId: "manga", feeling: "like", level: 3 }], favoriteGenres: [] });
  assert.equal(p.favorites?.length, 1);
  assert.deepEqual(p.favoriteGenres, []);
});

test("中身が何も無いファイルは弾く（記録を空で上書きしない）", () => {
  assert.throws(() => parseBackup("me", { lifeLog: [] }));
  assert.throws(() => parseBackup("me", null));
});
