// 好きなもの（2026-12-19）：データの読み込みと見つめ直しの集計
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeFavoriteItem,
  normalizeFavoriteGenres,
  normalizeFavoriteInsights,
  DEFAULT_FAVORITE_GENRES,
  type FavoriteItem,
} from "../src/domain/models.ts";
import { pointRanking, sharedPoints, genreSummary, usedPoints, splitPoints, genreOf, OTHER_GENRE } from "../src/domain/favorites.ts";

const fav = (p: Partial<FavoriteItem>): FavoriteItem =>
  normalizeFavoriteItem({ id: p.title, title: "x", genreId: "manga", feeling: "like", level: 2, points: [], createdAt: 1, ...p }, "u1");

test("好きなもの：壊れた値でも読める（好き嫌い・好き度・ポイントの重複）", () => {
  const item = normalizeFavoriteItem({ id: "a", title: "ONE PIECE", feeling: "???", level: 9, points: ["仲間", " 仲間 ", 3, ""] }, "u1");
  assert.equal(item.feeling, "like");
  assert.equal(item.level, 2);
  assert.deepEqual(item.points, ["仲間"]);
  assert.equal(item.genreId, "other");
  assert.equal(item.userId, "u1");
});

test("ジャンル：保存が無ければ最初の5つ、壊れた行は飛ばす", () => {
  assert.deepEqual(normalizeFavoriteGenres(undefined), DEFAULT_FAVORITE_GENRES);
  assert.deepEqual(normalizeFavoriteGenres([{ id: "game", label: "ゲーム" }, { label: "名前だけ" }]), [{ id: "game", label: "ゲーム", icon: "・" }]);
  assert.deepEqual(normalizeFavoriteInsights([{ id: "i", text: "仲間が好き", date: "2026-12-19" }, { id: "j" }]).length, 1);
});

test("見つめ直し：ポイントを多い順に、好きにも嫌いにも出るものを拾う", () => {
  const items = [
    fav({ title: "ONE PIECE", points: ["仲間", "成長"], level: 3 }),
    fav({ title: "ハイキュー", points: ["仲間"], genreId: "anime" }),
    fav({ title: "サンドウィッチマン", points: ["優しさ"], genreId: "comedian" }),
    fav({ title: "ある映画", points: ["成長"], feeling: "dislike", genreId: "movie" }),
  ];
  const likes = pointRanking(items, "like");
  assert.equal(likes[0].point, "仲間");
  assert.equal(likes[0].count, 2);
  assert.deepEqual(likes[0].titles, ["ONE PIECE", "ハイキュー"]);
  assert.deepEqual(sharedPoints(items).map((s) => s.point), ["成長"]);
  assert.equal(usedPoints(items)[0], "仲間");
});

test("ジャンルを消しても、書いたものは「その他」に残る", () => {
  const items = [fav({ title: "A", genreId: "deleted" }), fav({ title: "B", genreId: "manga", feeling: "dislike" })];
  const rows = genreSummary(items, DEFAULT_FAVORITE_GENRES);
  assert.equal(rows.find((r) => r.genre.id === "manga")?.dislike, 1);
  assert.equal(rows.find((r) => r.genre.id === OTHER_GENRE.id)?.like, 1);
  assert.equal(genreOf(items[0], DEFAULT_FAVORITE_GENRES).id, OTHER_GENRE.id);
});

test("ポイント入力は、読点・カンマ・中黒・空白で分ける", () => {
  assert.deepEqual(splitPoints("仲間、成長・ギャップ, 熱さ  仲間"), ["仲間", "成長", "ギャップ", "熱さ"]);
});
