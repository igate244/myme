import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NO_LIKES, addKind, againLike, blanks, chosenTop, cleanLabel, dropLike, endLike, findKind, foundOrder, kindGroup, kindLine, likeDetail, likeLines, likeRows, moveLike, normalizeLikes, renameKind, restNames, setMark, setTop, sharedWords,
  spanLabel, topOf, unsetTop, whenText, LIKE_KINDS, type LikesBook,
} from "../src/domain/likes.ts";
import { COLLECTION_CATS, normalizeSelfQA, type CollectionItem } from "../src/domain/selfQA.ts";
import type { FavoriteItem, StrategyItem } from "../src/domain/models.ts";

const item = (id: string, cat: string, title: string, createdAt = 1): CollectionItem => ({ id, cat, title, createdAt });
const fav = (id: string, title: string, level: 1 | 2 | 3, points: string[] = []): FavoriteItem => ({ id, userId: "u", genreId: "artist", feeling: "like", title, level, points, createdAt: 2, updatedAt: 2 });
const quote = (id: string, title: string, foundDate: string): StrategyItem => ({ id, userId: "u", category: "theory", kind: "quote", title, emotions: [], pinned: false, notes: [], fields: [], foundDate, verdict: "none", strength: 2, createdAt: `${foundDate}T00:00:00.000Z` });
const T = "2027-01-03";

test("前からある種類の id は、そのまま使える", () => {
  const ids = new Set(LIKE_KINDS.map((k) => k.id));
  for (const c of COLLECTION_CATS) assert.ok(ids.has(c.id), c.id);
  // 前の版に戻して保存しても、新しい種類に入れた名前は消えない
  assert.equal(normalizeSelfQA({ collection: [item("a", "time", "朝"), item("b", "own1", "雨の匂い")] }).collection.length, 2);
});

test("読み直しても同じ。おかしな値は捨てる", () => {
  const book = normalizeLikes({ kinds: [{ id: "k1", label: "匂い" }, { id: "k1", label: "二重" }, { id: "music", label: "かぶり" }, { label: "idなし" }], marks: { a: { since: "2026-13", until: "きのう", points: ["静か", "静か", ""] }, b: { since: "2015" }, c: {} }, tops: { time: [{ key: "a", from: T }, { key: "b", from: "2026" }], sound: [] } });
  assert.deepEqual(book, { kinds: [{ id: "k1", label: "匂い", own: true }], marks: { a: { points: ["静か"] }, b: { since: "2015" } }, tops: { time: [{ key: "a", from: T }] } });
  assert.deepEqual(normalizeLikes(JSON.parse(JSON.stringify(book))), book);
  for (const x of [null, [], "x", 3, { kinds: {}, marks: [], tops: null }]) assert.deepEqual(normalizeLikes(x), NO_LIKES);
});

test("いちばんを替えると、前のいちばんは時期を持って過去へ", () => {
  let b: LikesBook = setTop(NO_LIKES, "time", ["a"], "2026-10-01");
  assert.equal(setTop(b, "time", ["a"], T), b);
  b = setTop(b, "time", ["b"], T);
  assert.deepEqual(b.tops.time, [{ key: "a", from: "2026-10-01", to: T }, { key: "b", from: T }]);
  // 同じ年の中なら、後ろの年は書かない
  assert.equal(spanLabel(likeRows([item("a", "time", "朝")], [], setMark(NO_LIKES, ["a"], { since: "2026-03", until: "2026-09-01" }))[0], T), "2026年3月〜9月　前に好きだった");
  assert.equal(spanLabel(likeRows([item("a", "time", "朝")], [], setMark(NO_LIKES, ["a"], { until: "2026-09-01" }))[0], T), "〜2026年9月　前に好きだった");
  // その日のうちの選び直しは残さない。元に戻したら、前の続き
  b = setTop(b, "time", ["a"], T);
  assert.deepEqual(b.tops.time, [{ key: "a", from: "2026-10-01" }]);
  assert.deepEqual(unsetTop(b, "time", ["a"], "2027-02-01").tops.time, [{ key: "a", from: "2026-10-01", to: "2027-02-01" }]);
  const rows = likeRows([item("a", "time", "朝"), item("b", "time", "夜", 9)], [], setTop(b, "time", ["b"], "2027-03-01"));
  const g = kindGroup(LIKE_KINDS[0], rows);
  assert.equal(g.top?.title, "夜");
  assert.deepEqual(kindLine(g).dated.map((r) => spanLabel(r, "2027-03-02")), ["2026年10月〜3月1日　いちばんだった"]);
});

test("離れた好きは消えず、前に好きだったものに。また好きにもなれる", () => {
  const list = [item("a", "time", "朝", 1), item("b", "time", "夜", 2)];
  let b = setTop(setMark(NO_LIKES, ["a"], { since: "2015", points: ["静か"] }), "time", ["a"], "2026-10-01");
  b = endLike(b, "time", ["a"], T);
  const rows = likeRows(list, [], b);
  assert.equal(chosenTop(rows), undefined);
  assert.equal(topOf(rows)?.title, "夜");
  const a = rows.find((r) => r.key === "a")!;
  assert.equal(a.until, T);
  assert.equal(spanLabel(a, T), "2015年〜1月3日　前に好きだった");
  assert.deepEqual(a.points, ["静か"]);
  assert.equal(likeRows(list, [], againLike(b, ["a"])).find((r) => r.key === "a")?.until, undefined);
});

test("選んでいなければ、大好き → 新しいもの。くわしく書いたものと名前だけのものは1つに", () => {
  const rows = likeRows([item("c", "music", "A 楽団", 1), item("d", "music", "新しい歌", 9)], [fav("f", "a楽団", 3, ["声"])], setMark(NO_LIKES, ["f"], { since: "2010" }));
  assert.equal(rows.length, 2);
  assert.equal(topOf(rows)?.title, "A 楽団");
  const a = rows.find((r) => r.key === "c")!;
  assert.deepEqual([a.ids, a.points, a.since], [["c", "f"], ["声"], "2010"]);
  // 直すと、印は1か所にまとまる
  assert.deepEqual(setMark(setMark(NO_LIKES, ["f"], { since: "2010" }), a.ids, { points: ["力"] }).marks, { c: { since: "2010", points: ["力"] } });
});

test("刺さった言葉は好きな言葉に並ぶ。前のものの日付は、分からないまま", () => {
  const rows = likeRows([item("w", "words", "なんとかなる")], [], NO_LIKES, [quote("q1", "なんとかなる", "2026-01-01"), quote("q2", "急がば回れ", "2026-01-01"), quote("q3", "一歩ずつ", "2027-02-01"), { ...quote("q4", "真理", T), kind: "lesson" }]);
  assert.deepEqual(rows.map((r) => [r.title, r.since]), [["なんとかなる", undefined], ["急がば回れ", undefined], ["一歩ずつ", "2027-02-01"]]);
});

test("種類：作る・名前を変える・同じ名前は作らない・なくなった種類の中身は「もの」に", () => {
  const b = addKind(NO_LIKES, "k", "好きな匂い");
  assert.deepEqual(b.kinds, [{ id: "k", label: "匂い", own: true }]);
  assert.equal(addKind(b, "k2", " 匂い "), b);
  assert.equal(addKind(b, "k2", "好きな"), b);
  assert.equal(findKind(b, "好きな音")?.id, "sound");
  assert.equal(renameKind(b, "k", "香り").kinds[0].label, "香り");
  assert.equal(renameKind(b, "k", "音"), b);
  assert.equal(cleanLabel("好きな 手ざわり"), "手ざわり");
  assert.equal(likeRows([item("x", "gone", "石けん")], [], NO_LIKES)[0].kind, "other");
});

test("種類を移すと、いちばんだった間も一緒に。移した先の今のいちばんは替えない", () => {
  let b = setTop(setTop(NO_LIKES, "time", ["a"], "2026-01-01"), "me", ["z"], "2026-02-01");
  b = moveLike(b, "time", "me", ["a"], T);
  assert.deepEqual(b.tops, { time: [], me: [{ key: "a", from: "2026-01-01", to: T }, { key: "z", from: "2026-02-01" }] });
  assert.deepEqual(dropLike(setMark(b, ["a"], { since: "2020" }), ["a"]), { kinds: [], marks: {}, tops: { time: [], me: [{ key: "z", from: "2026-02-01" }] } });
});

test("重なる言葉は、今も好きな2つ以上に付いたものだけ", () => {
  let b = setMark(NO_LIKES, ["a"], { points: ["静か", "ひとり"] });
  b = setMark(b, ["b"], { points: ["静か"] });
  b = setMark(b, ["c"], { points: ["ひとり"], until: T });
  const rows = likeRows([item("a", "time", "夜"), item("b", "sound", "雨"), item("c", "places", "海")], [], b);
  assert.deepEqual(sharedWords(rows), [{ word: "静か", count: 2 }]);
});

test("並び：見つけた順（年だけ・月だけも）、分からないものは最後", () => {
  let b = NO_LIKES;
  for (const [k, since] of [["a", "2027-01-02"], ["b", "2026-12"], ["c", "2015"], ["d", "2027-01-01"]]) b = setMark(b, [k], { since });
  const rows = likeRows(["a", "b", "c", "d", "e"].map((k) => item(k, "time", k)), [], b);
  assert.deepEqual(foundOrder(rows).map((g) => [g.label, g.rows.map((r) => r.key).join("")]), [["2027年1月", "ad"], ["2026年12月", "b"], ["2015年", "c"], ["いつからかは分からない", "e"]]);
  assert.deepEqual([whenText("2027-01-02", T), whenText("2026-12-24", T), whenText("2026-12", T), whenText("2015", T)], ["1月2日", "2026年12月", "2026年12月", "2015年"]);
});

test("空欄：少ないうちは3つ、増えたら日替わりで1つ。自分で作った空の種類はいつも", () => {
  assert.deepEqual(blanks([], NO_LIKES, T).map((x) => x.label), ["時間", "音", "言葉"]);
  const rows = likeRows(["time", "sound", "words"].map((k) => item(k, k, k)), [], NO_LIKES);
  const [one, next] = [blanks(rows, NO_LIKES, T), blanks(rows, NO_LIKES, "2027-01-04")];
  assert.equal(one.length, 1);
  assert.notEqual(one[0].label, next[0].label);
  assert.deepEqual(blanks(rows, addKind(NO_LIKES, "k", "失敗談"), T), [{ label: "失敗談", kind: "k" }]);
});

test("1行に入る分だけ名前を出す", () => {
  const rows = likeRows(Array.from({ length: 12 }, (_, i) => item(`x${i}`, "music", `とても長い名前の楽団その${i}番目の演奏会`)), [], NO_LIKES);
  const r = restNames(rows);
  assert.ok(r.names.every((n) => n.length <= 16) && r.names.length >= 1);
  assert.equal(r.names.length + r.more, 12);
});

test("文にする：選んだいちばん・離れたもの・自分で作った種類も落とさない", () => {
  let b = addKind(NO_LIKES, "k", "匂い");
  b = setTop(b, "time", ["a"], "2026-10-01");
  b = endLike(b, "time", ["c"], T);
  const rows = likeRows([item("a", "time", "夜"), item("b", "time", "朝"), item("c", "time", "昼"), item("d", "k", "雨あがり")], [], b);
  assert.deepEqual(likeLines(rows, b), ["- 好きな時間：今のいちばん＝夜／朝／前に好きだった（今は離れている）：昼", "- 好きな匂い：雨あがり"]);
  assert.deepEqual(likeDetail(rows[0]), ["この種類のいちばん：2026-10-01〜今"]);
  assert.deepEqual(likeDetail(rows[1]), []);
});
