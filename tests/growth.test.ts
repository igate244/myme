// 子どもの成長（文の記録と作品のタイムライン・学年・写真の並べ方）
import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_FILTER, buildGrowth, filterWorks, gradeChoices, gradeChoicesOf, gradeOf, guessMark, isWorkEntry, justify, kidFields, kidsOf, kindFields, kindsLabel, kindsOf, logText, nendoOf, nendosOf, normalizeWork, opensInDrive, photoGroups, toggleKid, type Work } from "../src/domain/growth.ts";
import { driveIdIn, linkProblem } from "../src/components/kiroku/linkedMovies.ts";
import { namesOf, whenText, whoText } from "../src/components/growth/growthParts.ts";
import { exifThumbOf, shotDateOf } from "../src/domain/shotDate.ts";
import { normalizeGrowthLog, type GrowthLog, type GrowthTag } from "../src/domain/models.ts";

const log = (id: string, childId: string, date: string, tags: GrowthTag[] = [], at = 1): GrowthLog => ({ id, childId, date, content: id, tags, createdAt: at });
const work = (id: string, childId: string, when: string | number, over: Partial<Work> = {}): Work => ({ id, childId, ...(typeof when === "string" ? { date: when } : { nendo: when }), kind: "art", photos: [{ ref: `${id}|${id}s`, w: 4, h: 3 }], createdAt: 1, ...over });
const kids = [{ id: "a", name: "花子", birthDate: "2017-10-01" }, { id: "b", name: "太郎", birthDate: "2021-08-20" }];

test("年度は4月から。3月31日までは前の年度", () => {
  assert.equal(nendoOf("2026-04-01"), 2026);
  assert.equal(nendoOf("2027-03-31"), 2026);
  assert.equal(nendoOf("こわれた日付"), null);
});

test("学年：4月2日〜翌4月1日生まれが同じ学年", () => {
  assert.equal(gradeOf("2021-08-20", 2026), "年中");
  assert.equal(gradeOf("2020-04-02", 2026), "年長");
  assert.equal(gradeOf("2020-04-01", 2026), "小1");
  assert.equal(gradeOf("2017-10-01", 2026), "小3");
  assert.equal(gradeOf("2021-08-20", 2021), "生まれた年");
  assert.equal(gradeOf("2021-08-20", 2022), "0歳児");
  assert.equal(gradeOf("2020-04-01", 2020), "0歳児"); // 生まれた年度がそのまま0歳児
  assert.equal(gradeOf("2021-08-20", 2020), null); // 生まれる前
  assert.equal(gradeOf(undefined, 2026), null);
  assert.equal(gradeOf("1000-05-05", 2026), null); // 生まれ年が分からない
  assert.equal(gradeOf("2000-05-05", 2018), "高3");
});

test("選べる学年は、今から生まれた年度まで", () => {
  assert.deepEqual(gradeChoices("2023-08-20", "2026-12-29").map((g) => g.label), ["2歳児", "1歳児", "0歳児", "生まれた年"]);
  assert.equal(gradeChoices(undefined, "2026-12-29")[0].label, "2026年度");
});

test("タイムライン：文も作品も、あった時期の新しい順。記録は1件も落とさない", () => {
  const logs = [log("l1", "a", "2026-11-15"), log("l2", "b", "2025-04-08"), log("l3", "消した子", "2024-01-01"), log("l4", "a", "")];
  const works = [work("w1", "b", "2026-11-28"), work("w2", "b", 2025), work("w3", "a", "2026-01-10", { createdAt: 999 })];
  const g = buildGrowth(logs, works, kids);
  assert.deepEqual(g.map((x) => x.nendo), [2026, 2025, 2023, 2021, 2017, null]);
  assert.deepEqual(g[0].entries.map((e) => e.key), ["works-b-2026-11-28", "log-l1"]);
  // あとから入れても、古い作品は古い所へ。日付の分からないものは年度のいちばん下
  assert.deepEqual(g[1].entries.map((e) => e.key), ["works-a-2026-01-10", "log-l2", "works-b-n2025"]);
  assert.equal(g.flatMap((x) => x.entries).filter((e) => e.type === "log").length, logs.length);
  assert.equal(g.flatMap((x) => x.entries).filter((e) => e.type === "birth").length, 2);
});

test("同じ子の同じ日の作品は1枚にまとめ、入れた順のまま。ほかの子とは混ぜない", () => {
  const works = [work("w2", "b", "2026-10-30", { createdAt: 12 }), work("w1", "b", "2026-10-30", { createdAt: 11 }), work("w3", "a", "2026-10-30")];
  const [g] = buildGrowth([], works, []);
  assert.deepEqual(g.entries.map((e) => (e.type === "works" ? e.works.map((w) => w.id) : [])), [["w1", "w2"], ["w3"]]);
});

test("絞りこみ：子ども・種類・印・年度", () => {
  const logs = [log("l1", "a", "2026-11-15", ["event"]), log("l2", "b", "2026-09-12", ["dialogue"]), log("l3", "b", "2025-06-01", ["dialogue"])];
  const works = [work("w1", "b", "2026-11-28"), work("w2", "b", "2026-05-05", { kind: "craft" })];
  const keys = (f: Partial<typeof NO_FILTER>): string[] => buildGrowth(logs, works, kids, { ...NO_FILTER, ...f }).flatMap((g) => g.entries.map((e) => e.key));
  assert.deepEqual(keys({ child: "b", tag: "dialogue" }), ["log-l2", "log-l3"]);
  assert.deepEqual(keys({ tag: "craft" }), ["works-b-2026-05-05"]);
  assert.deepEqual(keys({ tag: "dialogue", nendo: 2025 }), ["log-l3"]);
  assert.deepEqual(keys({ child: "a" }), ["log-l1", "birth-a"]);
  assert.deepEqual(nendosOf(logs, works), [2026, 2025]);
});

test("写真だけのページ：写真のある作品を、年度ごとにタイムラインと同じ順で", () => {
  const works = [work("w1", "b", "2026-11-28"), work("w2", "a", 2026), work("w3", "a", "2025-05-05"), work("w4", "a", "2025-06-06", { photos: [] })];
  assert.deepEqual(photoGroups(works, []).map((g) => [g.nendo, g.works.map((w) => w.id)]), [[2026, ["w1", "w2"]], [2025, ["w3"]]]);
});

test("作品：こわれた所があっても、写真と作品は残す", () => {
  assert.equal(normalizeWork({ kind: "art" }), null);
  const w = normalizeWork({ id: "x", childId: 3, date: "2026-02-31", nendo: 2025, kind: "なにか", photos: [{ ref: "a|b", w: 0 }, { w: 3 }, null], note: "  ", createdAt: "x" });
  assert.deepEqual(w, { id: "x", childId: "", nendo: 2025, kind: "art", photos: [{ ref: "a|b", w: 1, h: 1 }], createdAt: 0 });
  // 今の形はそのまま行って帰ってくる
  const full = work("y", "a", "2026-01-01", { note: "「おうち」", by: "x@example.com", byName: "ばあば" });
  assert.deepEqual(normalizeWork(JSON.parse(JSON.stringify(full))), full);
});

test("敷きつめ：1枚も落とさず、はみ出さず、最後の段のほかは横幅ぴったり", () => {
  const ratios = [1.4, 0.7, 1, 1.4, 1.5, 0.75, 1.33, 1.33, 0.7, 5, 0.1, 1, 1.5];
  for (const width of [280, 350, 560]) {
    const rows = justify(ratios, width, 110, 4);
    assert.deepEqual(rows.flatMap((r) => r.tiles.map((t) => t.index)), ratios.map((_, i) => i));
    rows.forEach((r, i) => {
      const w = r.tiles.reduce((n, t) => n + t.width, 0) + 4 * (r.tiles.length - 1);
      assert.ok(w <= width + 0.01, `${width} の ${i} 段目が ${w}`);
      if (i < rows.length - 1) assert.ok(Math.abs(w - width) < 0.01);
      assert.ok(r.height > 50 && r.height < 260, `${width} の ${i} 段目の高さ ${r.height}`);
    });
  }
  assert.deepEqual(justify([], 300, 100, 4), []);
  // 縦長が1枚だけでも、大きくのばさない
  assert.equal(justify([0.7], 350, 110, 4)[0].height, 110);
});

const exif = (le: boolean, date: string, sub = true): Uint8Array => {
  const b = new Uint8Array(200);
  const v = new DataView(b.buffer);
  b.set([0xff, 0xd8, 0xff, 0xe1, 0, 0, 0x45, 0x78, 0x69, 0x66, 0, 0]);
  const at = 12;
  v.setUint16(at, le ? 0x4949 : 0x4d4d);
  v.setUint16(at + 2, 42, le);
  v.setUint32(at + 4, 8, le);
  v.setUint16(at + 8, 1, le);
  v.setUint16(at + 10, sub ? 0x8769 : 0x0132, le);
  v.setUint32(at + 18, sub ? 40 : 80, le);
  v.setUint16(at + 40, 1, le);
  v.setUint16(at + 42, 0x9003, le);
  v.setUint32(at + 50, 80, le);
  [...`${date} 10:20:30`].forEach((c, i) => (b[at + 80 + i] = c.charCodeAt(0)));
  return b;
};
test("撮った日：写真の中の日付を読む。無い・こわれているときは null", () => {
  assert.equal(shotDateOf(exif(true, "2025:10:30")), "2025-10-30");
  assert.equal(shotDateOf(exif(false, "2025:10:30")), "2025-10-30");
  assert.equal(shotDateOf(exif(true, "2024:03:01", false)), "2024-03-01");
  assert.equal(shotDateOf(exif(true, "0000:00:00")), null);
  assert.equal(shotDateOf(exif(true, "2025:10:30").subarray(0, 60)), null);
  assert.equal(shotDateOf(new Uint8Array(20)), null);
});

test("開けない形（HEIC など）：中の小さい絵を取り出す。無い・こわれているときは null", () => {
  assert.equal(exifThumbOf(exif(true, "2025:10:30")), null);
  const b = exif(false, "2025:10:30");
  const v = new DataView(b.buffer);
  v.setUint32(12 + 22, 104); // 次の一覧
  v.setUint16(12 + 104, 2);
  v.setUint16(12 + 106, 0x0201);
  v.setUint32(12 + 114, 140);
  v.setUint16(12 + 118, 0x0202);
  v.setUint32(12 + 126, 6);
  b.set([0xff, 0xd8, 1, 2, 0xff, 0xd9], 12 + 140);
  assert.deepEqual(exifThumbOf(b), new Uint8Array([0xff, 0xd8, 1, 2, 0xff, 0xd9]));
  assert.equal(exifThumbOf(b.subarray(0, 154)), null);
  const w = normalizeWork({ id: "x", childId: "a", nendo: 2025, kind: "art", photos: [{ ref: "a", w: 4, h: 3, type: "image/heic" }], createdAt: 0 });
  assert.equal(w?.photos[0].type, "image/heic");
});

test("種類はいくつでも：絵日記は、絵でも作文でもしぼれる。1つだけの前からの形は変えない", () => {
  const diary = work("d", "a", "2026-12-29", kindFields(["writing", "art"]));
  assert.deepEqual([diary.kind, diary.kinds], ["art", ["art", "writing"]]);
  assert.deepEqual(normalizeWork(JSON.parse(JSON.stringify(diary))), diary);
  const old = work("o", "a", "2026-12-28", { kind: "writing" });
  assert.deepEqual(kindFields(["writing"]), { kind: "writing" });
  assert.equal("kinds" in (normalizeWork(old) as Work), false);
  const ids = (tag: string): string[] => filterWorks([diary, old], { ...NO_FILTER, tag }).map((w) => w.id);
  assert.deepEqual([ids("art"), ids("writing"), ids("craft")], [["d"], ["d", "o"], []]);
  assert.equal(kindsLabel(kindsOf(diary)), "絵・作文");
  assert.deepEqual(normalizeWork({ id: "x", kinds: ["なにか", "craft", "craft"] })?.kind, "craft");
});

test("文の記録の写真：無い記録は前の形のまま。ある記録は写真のページに、作品と同じ並びで出る", () => {
  const plain = { id: "g1", childId: "b", date: "2026-11-01", content: "あ", tags: ["event"], createdAt: 1 };
  assert.ok(!("photos" in normalizeGrowthLog(plain)));
  assert.ok(!("photos" in normalizeGrowthLog({ ...plain, photos: [] })) && !("photos" in normalizeGrowthLog({ ...plain, photos: "x" })));
  const g = normalizeGrowthLog({ ...plain, id: "g2", content: "ピアノ発表会！\nつづき", photos: [{ ref: "F|S", w: 4, h: 3 }, null, { w: 1 }] });
  assert.deepEqual(g.photos, [{ ref: "F|S", w: 4, h: 3 }]);
  assert.deepEqual(logText(g), { title: "ピアノ発表会！", more: "つづき" });
  const work: Work = { id: "w1", childId: "b", date: "2026-10-01", kind: "art", photos: [{ ref: "a", w: 1, h: 1 }], createdAt: 1 };
  const ids = (f = NO_FILTER): string[] => photoGroups([work], [normalizeGrowthLog(plain), g], f).flatMap((x) => x.works.map((w) => w.id));
  assert.deepEqual(ids(), ["log-g2", "w1"]);
  assert.deepEqual(ids({ ...NO_FILTER, tag: "event" }), ["log-g2"]);
  assert.deepEqual(ids({ ...NO_FILTER, tag: "art" }), ["w1"]);
  assert.deepEqual(ids({ ...NO_FILTER, child: "a" }), []);
});

test("ドライブのリンクから、動画の id だけを取り出す。フォルダ・ほかのサービス・まぎらわしいアドレスは受け取らない", () => {
  const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz_-12345";
  for (const u of [`https://drive.google.com/file/d/${id}/view?usp=sharing`, `https://drive.google.com/file/d/${id}/view?usp=drive_link`, `https://drive.google.com/file/u/0/d/${id}/view`, `https://drive.google.com/open?id=${id}`, `https://drive.google.com/uc?export=download&id=${id}`, `発表会の動画 https://drive.google.com/file/d/${id}/view\nみてね`]) assert.equal(driveIdIn(u), id, u);
  for (const u of ["", "abc", id, `https://drive.google.com/drive/folders/${id}`, "https://photos.app.goo.gl/abcdefghijklmnop", `https://drive.google.com.example.com/file/d/${id}/view`, `https://example.com/?u=https://drive.google.com/file/d/${id}`, "https://drive.google.com/file/d/short/view", `https://drive.google.com/open?id=${id}'x`]) assert.equal(driveIdIn(u), null, u);
  assert.match(linkProblem("https://photos.app.goo.gl/x"), /フォト/);
  assert.match(linkProblem(`https://drive.google.com/drive/folders/${id}`), /フォルダ/);
  const g = normalizeGrowthLog({ id: "g", childId: "b", date: "2026-11-01", content: "あ", tags: [], createdAt: 1, photos: [{ ref: "F|S", w: 4, h: 3, type: "video/mp4", linked: true }, { ref: "pending:x", w: 1, h: 1, type: "video/mp4", linked: true }, { ref: "A|B", w: 4, h: 3, linked: "x" }] });
  assert.deepEqual(g.photos?.filter((p) => opensInDrive(p)).map((p) => p.ref.split("|")[0]), ["F", "pending:x"]);
});

test("印は1つの並び：作品にも行事などを付けられて、どちらの記録もしぼれる。前からの形は変えない", () => {
  assert.deepEqual(kindFields(["event", "art"]), { kind: "art", marks: ["art", "event"] });
  assert.deepEqual(kindFields(["writing", "event", "art"]), { kind: "art", kinds: ["art", "writing"], marks: ["art", "writing", "event"] });
  assert.deepEqual(kindFields([]), { kind: "art", marks: [] }); // 印の無い写真を「絵」にしない
  assert.equal(kindsLabel(["other", "event", "art", "まえの印"]), "絵・行事・その他・まえの印");
  const w = normalizeWork({ id: "w", childId: "a", date: "2026-05-01", ...kindFields(["event"]), photos: [{ ref: "x", w: 1, h: 1 }] }) as Work;
  assert.deepEqual(kindsOf(w), ["event"]);
  assert.deepEqual(kindsOf(normalizeWork({ id: "n", ...kindFields([]) }) as Work), []);
  assert.deepEqual(kindsOf(normalizeWork({ id: "o", kind: "craft" }) as Work), ["craft"]);
  const f = (tag: string) => buildGrowth([log("l", "a", "2026-05-02", ["art", "event"])], [w], [], { ...NO_FILTER, tag }).flatMap((g) => g.entries.map((e) => e.key));
  assert.deepEqual(f("event"), ["log-l", "works-a-2026-05-01"]);
  assert.deepEqual(f("art"), ["log-l"]);
  assert.deepEqual(f("skill"), []);
});

test("残し方：文があって作品だけの印でなければ文の記録、それ以外の写真は作品", () => {
  assert.equal(isWorkEntry({ photos: 0, text: "はじめて歩いた", marks: ["art"] }), false);
  assert.equal(isWorkEntry({ photos: 1, text: "", marks: [] }), true);
  assert.equal(isWorkEntry({ photos: 1, text: " ", marks: ["event"] }), true);
  assert.equal(isWorkEntry({ photos: 2, text: "「おうち」", marks: ["art", "writing"] }), true);
  assert.equal(isWorkEntry({ photos: 2, text: "ピアノ発表会！", marks: ["event"] }), false);
  assert.equal(isWorkEntry({ photos: 1, text: "たのしかった", marks: [] }), false);
});

test("言葉から先に付ける印は1つだけ。思い当たらなければ付けない", () => {
  assert.deepEqual(guessMark("ピアノ発表会！\nドレスで最後まで弾けた"), { id: "event", word: "発表会" });
  assert.equal(guessMark("「おつきさま、ついてくるね」と帰りの車で")?.id, "dialogue");
  assert.equal(guessMark("自転車に乗れた")?.id, "skill");
  assert.equal(guessMark("みんなで公園"), null);
  assert.equal(guessMark(""), null);
});

test("日付の分からない文の記録：その年度のいちばん下に出て、年度でしぼれる", () => {
  const g = normalizeGrowthLog({ id: "g", childId: "b", date: "", nendo: 2025, content: "むかしの話", tags: ["other"], createdAt: 1 });
  assert.equal(g.nendo, 2025);
  assert.equal("nendo" in normalizeGrowthLog({ id: "h", date: "2026-01-01", content: "x" }), false);
  const list = buildGrowth([g, log("n", "b", "2025-06-01"), log("m", "b", "2026-06-01")], [], []);
  assert.deepEqual(list.map((x) => [x.nendo, x.entries.map((e) => e.key)]), [[2026, ["log-m"]], [2025, ["log-n", "log-g"]]]);
  assert.deepEqual(nendosOf([g], []), [2025]);
  assert.equal(buildGrowth([g], [], [], { ...NO_FILTER, nendo: 2025 }).length, 1);
  assert.equal(buildGrowth([g], [], [], { ...NO_FILTER, nendo: 2026 }).length, 0);
});

/* ---------------------------------------------------------------- 2人以上の記録（2026-12-30） */

test("だれの：1人なら前からの形のまま。2人以上でも1人目は childId に残り、読み書きしても変わらない", () => {
  assert.deepEqual(kidFields(["a"]), { childId: "a" });
  assert.deepEqual(kidFields(["a", "b", "a", ""]), { childId: "a", childIds: ["a", "b"] });
  assert.deepEqual(kidFields([]), { childId: "" });
  assert.deepEqual(kidsOf({ childId: "b" }), ["b"]);
  // 1人しか知らない前の版で「だれの」を変えた記録：childId のほうを信じる
  assert.deepEqual(kidsOf({ childId: "c", childIds: ["a", "b"] }), ["c"]);
  const g = log("g", "a", "2026-11-01");
  for (const x of [g, { ...g, childIds: ["a", "b"] }]) assert.deepEqual(kidsOf(normalizeGrowthLog(JSON.parse(JSON.stringify(normalizeGrowthLog(x))))), kidsOf(x));
  assert.equal("childIds" in normalizeGrowthLog(g), false);
  const w = work("w", "a", 2024, { childIds: ["a", "b"] });
  assert.deepEqual(normalizeWork(w), w);
  assert.equal("childIds" in (normalizeWork(work("w", "a", 2024)) as Work), false);
  for (const bad of [["a"], [], "ab", [1, 2], { a: 1 }, null, ["b", "a"]]) assert.deepEqual(kidsOf(normalizeWork({ ...work("w", "a", 2024), childIds: bad }) as Work), ["a"], JSON.stringify(bad));
});

test("だれのを押す：足す・外す。並びは一覧の順。一覧にいない子は、押さないかぎり残る", () => {
  const order = ["a", "b", "c"];
  assert.deepEqual(toggleKid([], "b", order), ["b"]);
  assert.deepEqual(toggleKid(["b"], "a", order), ["a", "b"]);
  assert.deepEqual(toggleKid(["a", "b"], "a", order), ["b"]);
  assert.deepEqual(toggleKid(["b"], "b", order), []);
  assert.deepEqual(toggleKid(["zz", "b"], "a", order), ["a", "b", "zz"]);
});

test("2人の記録：どの子でしぼっても出て、全員では1回だけ。まとめるのは、顔ぶれが同じ日の作品だけ", () => {
  const logs = [log("L", "a", "2026-11-15")].map((g) => ({ ...g, childIds: ["a", "b"] }));
  const works = [work("w1", "a", "2026-11-28", { childIds: ["a", "b"] }), work("w2", "b", "2026-11-28", { childIds: ["b", "a"] }), work("w3", "a", "2026-11-28"), work("w4", "a", 2024, { childIds: ["a", "b"] })];
  const ids = (child: string | null): string[] =>
    buildGrowth(logs, works, [], { ...NO_FILTER, child }).flatMap((g) => g.entries.map((e) => (e.type === "works" ? e.works.map((w) => w.id).join("+") : e.type === "log" ? e.log.id : "")));
  assert.deepEqual(ids(null).sort(), ["L", "w1+w2", "w3", "w4"]);
  assert.deepEqual(ids("a").sort(), ["L", "w1+w2", "w3", "w4"]);
  assert.deepEqual(ids("b").sort(), ["L", "w1+w2", "w4"]);
  assert.deepEqual(ids("c"), []);
  const shot = { ...logs[0], photos: [{ ref: "x", w: 4, h: 3 }] };
  for (const child of [null, "a", "b"]) assert.equal(photoGroups([], [shot], { ...NO_FILTER, child }).flatMap((g) => g.works).length, 1);
  assert.deepEqual(kidsOf(photoGroups([], [shot])[0].works[0]), ["a", "b"]);
});

test("何人かの学年：みんなが生まれたあとの年度だけを、学年を並べて", () => {
  const both = [kids[0].birthDate, kids[1].birthDate];
  assert.deepEqual(gradeChoicesOf(both, "2026-12-30").map((g) => g.label), ["小3・年中", "小2・年少", "小1・2歳児", "年長・1歳児", "年中・0歳児", "年少・生まれた年"]);
  assert.deepEqual(gradeChoicesOf([both[0]], "2026-12-30"), gradeChoices(both[0], "2026-12-30"));
  assert.equal(gradeChoicesOf([], "2026-12-30")[0].label, "2026年度");
  assert.equal(gradeChoicesOf([both[0], both[0]], "2026-12-30")[0].label, "小3"); // ふたご
  assert.equal(gradeChoicesOf([undefined, undefined], "2026-12-30")[0].label, "2026年度");
});

test("名前と年を1行に：日付があれば年だけ、無ければ学年", () => {
  const baby = { id: "c", name: "桃", birthDate: "2026-07-20" };
  assert.equal(whoText([...kids, baby], { date: "2026-12-29" }, 2026), "花子 9歳・太郎 5歳・桃 5ヶ月");
  assert.equal(whoText(kids, {}, 2025), "花子 小2・太郎 年少のころ");
  assert.equal(whoText([kids[0], { id: "x", name: "（一覧にない人）" }], {}, 2025), "花子・（一覧にない人） 2025年度のころ");
  assert.equal(whoText(kids, {}, null), "花子・太郎");
  assert.equal(namesOf(kids), "花子・太郎");
  assert.equal(whenText(kids, work("w", "a", "2026-11-28")), "2026年11月28日");
  assert.equal(whenText(kids, work("w", "a", 2025)), "2025年度・日付は分からない");
  assert.equal(whenText([kids[1]], work("w", "b", "2026-11-28")), "年中・2026年11月28日");
});
