// 睡眠の点：配点の線・いつもとの差・記録が欠けた日・途中で起きて記録が切れた晩（中身は作りもの）
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeBodyDayPlain, shiftDate, type BodyDay } from "../src/domain/body.ts";
import { SLEEP_SCORE, coverNote, nightOf, normalizeSleepGoal, pointsAt, sleepScores, type SleepItemKey, type SleepScore } from "../src/domain/sleepScore.ts";

const D = "2026-03-20";
/** date の朝に起きた晩。bed は「23:20」（夜）か「1:10」（夜中すぎ） */
const at = (date: string, hm: string): number => {
  const [h, m] = hm.split(":").map(Number);
  const [y, mo, d] = (h >= 12 ? shiftDate(date, -1) : date).split("-").map(Number);
  return new Date(y, mo - 1, d, h, m).getTime();
};
const night = (date: string, o: { sleep?: number; bed?: string; awake?: number | null; hr?: number | null; stages?: unknown; hrSeries?: string } = {}): BodyDay => {
  const start = at(date, o.bed ?? "22:20");
  return normalizeBodyDayPlain(date, {
    sleepMin: o.sleep ?? 450,
    awakeMin: o.awake === undefined ? 10 : o.awake,
    hrSleepAvg: o.hr === undefined ? 55 : o.hr,
    sleepStartMs: start,
    sleepEndMs: start + 480 * 60000,
    stages: o.stages ? JSON.stringify(o.stages) : undefined,
    hrSeries: o.hrSeries,
  });
};
const history = (n: number): BodyDay[] => Array.from({ length: n }, (_, i) => night(shiftDate(D, -1 - i)));
const scoreOf = (last: BodyDay, n = 28): SleepScore => sleepScores([last, ...history(n)])[D];
const got = (s: SleepScore, k: SleepItemKey): number | null => s.items.find((i) => i.key === k)?.got ?? null;

test("満点の合計は100点", () => {
  assert.equal(Object.values(SLEEP_SCORE).reduce((a, x) => a + x.max, 0), 100);
  for (const x of Object.values(SLEEP_SCORE)) assert.equal(Math.max(...x.points.map((p) => p[1])), x.max);
});

test("時間：7時間半40・7時間37・6時間29・5時間18・4時間8・3時間以下0、間は比例", () => {
  const t = (min: number): number => pointsAt(SLEEP_SCORE.time.points, min);
  assert.deepEqual([600, 450, 420, 360, 300, 240, 180, 60].map(t), [40, 40, 37, 29, 18, 8, 0, 0]);
  assert.equal(t(390), 33);
  assert.equal(t(330), 23.5);
});

test("全部いつもどおりなら100点、内訳を足すと合計になる", () => {
  assert.equal(scoreOf(night(D)).total, 100);
  const s = scoreOf(night(D, { sleep: 380, bed: "23:20", awake: 35, hr: 60 }));
  assert.equal(s.items.reduce((a, i) => a + (i.got as number), 0), s.total);
  assert.ok((s.total as number) > 70 && (s.total as number) < 90);
});

test("寝る時刻：目標より早い日は減らさない。30分おくれまで満点、3時間おくれで0", () => {
  const at22 = (bed: string, goal = "22:00"): { got: number | null; note: string } => sleepScores([night(D, { bed })], { bed: goal })[D].items[1];
  assert.deepEqual(["19:30", "21:40", "22:00", "22:30", "23:45", "1:00", "3:00"].map((b) => at22(b).got), [25, 25, 25, 25, 13, 0, 0]);
  assert.deepEqual(["21:40", "22:00", "23:10"].map((b) => at22(b).note), ["より20分早い", "ちょうど", "より1時間10分遅い"]);
  // 0時をまたぐ目標
  assert.deepEqual(["23:00", "0:30", "1:00", "2:15", "3:30"].map((b) => at22(b, "00:30").got), [25, 25, 25, 13, 0]);
  assert.equal(at22("23:00", "00:30").note, "より1時間30分早い");
  assert.deepEqual(["23:40", "0:10", "2:45"].map((b) => at22(b, "23:45").got), [25, 25, 0]);
});

test("目標：はじめは22:00。読めない形も22:00", () => {
  assert.deepEqual([undefined, null, {}, { bed: "25:00" }, { bed: "" }, { bed: 5 }].map((x) => normalizeSleepGoal(x).bed), Array(6).fill("22:00"));
  assert.equal(normalizeSleepGoal({ bed: "00:30" }).bed, "00:30");
  assert.equal(got(sleepScores([night(D, { bed: "1:00" })])[D], "bed"), 0);
});

test("途中で起きた：20分まで満点、90分で0", () => {
  assert.deepEqual([0, 20, 55, 90, 120].map((awake) => got(scoreOf(night(D, { awake })), "wake")), [20, 20, 10, 0, 0]);
});

test("心拍：3回高いところから減って、12回で0。低いのは減らさない", () => {
  assert.deepEqual([45, 55, 58, 67, 75].map((hr) => got(scoreOf(night(D, { hr })), "heart")), [15, 15, 15, 0, 0]);
  assert.equal(got(scoreOf(night(D, { hr: 61 })), "heart"), 10);
});

test("その日は「いつも」に入れない。昔すぎる日も入れない", () => {
  const days = [night(D, { hr: 90 }), ...history(28), ...Array.from({ length: 20 }, (_, i) => night(shiftDate(D, -29 - i), { hr: 80 }))];
  assert.match(sleepScores(days)[D].items[3].note, /いつも 55 より約35高い/);
});

test("心拍や途中で起きた記録が無い日：0点にせず、残りの割合で出す", () => {
  const s = scoreOf(night(D, { hr: null }));
  assert.equal(s.total, 100);
  assert.equal(s.cover, 85);
  assert.deepEqual(coverNote(s), { text: "心拍は測れていないので、残り3つの割合で計算した", sum: "85 / 85 → 100点" });
  const low = scoreOf(night(D, { hr: null, sleep: 330, bed: "23:30", awake: 55 }));
  assert.deepEqual([low.got, low.total], [49, 58]);
  assert.equal(scoreOf(night(D, { hr: null, awake: null })).cover, 65);
  assert.equal(coverNote(scoreOf(night(D))), null);
});

test("使い始め：いつもの心拍が作れないうちは、心拍を抜く。足りなければ合計を出さない", () => {
  const first = sleepScores([night(D, { sleep: 420 })])[D];
  assert.deepEqual([got(first, "bed"), got(first, "heart"), first.total], [25, null, Math.round((82 / 85) * 100)]);
  assert.match(first.items[3].note, /あと7晩/);
  assert.match(coverNote(first)?.text ?? "", /心拍はまだ点を付けられないので/);
  const only = sleepScores([normalizeBodyDayPlain(D, { sleepMin: 420, awakeMin: null })])[D];
  assert.equal(only.total, null);
  assert.match(coverNote(only)?.text ?? "", /合計の点は出していない/);
  assert.equal(got(scoreOf(night(D), 6), "heart"), null);
  assert.equal(got(scoreOf(night(D), 7), "heart"), 15);
});

test("睡眠の記録が無い日・昼寝だけの日は点が無い", () => {
  const nap = normalizeBodyDayPlain(D, { sleepMin: 50, awakeMin: 0, sleepStartMs: at(D, "9:00") + 5 * 3600000 });
  assert.equal(sleepScores([normalizeBodyDayPlain(D, { steps: 3000 }), ...history(28)])[D], undefined);
  assert.equal(scoreOf(nap), undefined);
});

/** [段階, はじまり, おわり]（分。23:20 から数える） */
const stages = (list: Array<[number, number, number]>) => list.map(([g, s, e]) => ({ g, s: at(D, "22:20") + s * 60000, e: at(D, "22:20") + e * 60000 }));

test("夜中に起きて記録が2つに切れた晩：切れていた間も「途中で起きた」に足す", () => {
  const d = night(D, { sleep: 390, awake: 5, stages: stages([[2, 0, 180], [0, 180, 185], [2, 225, 435]]) });
  assert.deepEqual(nightOf(d), { awakeMin: 45, outMin: 40, heart: 55 });
  const item = scoreOf(d).items[2];
  assert.equal(item.value, "45分");
  assert.match(item.note, /うち40分/);
});

test("朝の短い二度寝は、途中で起きたに数えない。段階の小さなすきまも数えない", () => {
  assert.equal(nightOf(night(D, { stages: stages([[2, 0, 400], [2, 450, 480]]) })).outMin, 0);
  assert.deepEqual(nightOf(night(D, { stages: stages([[2, 0, 200], [3, 202, 400]]) })), { awakeMin: 10, outMin: 0, heart: 55 });
});

test("昼寝した日：途中で起きた時間と心拍は、夜の分だけで見る", () => {
  const p = (min: number, v: number): string => `${at(D, "22:20") + min * 60000},${v}`;
  const d = night(D, { sleep: 440, awake: 30, hr: 70, stages: stages([[2, 0, 200], [0, 200, 210], [2, 210, 390], [2, 840, 880], [0, 880, 900]]), hrSeries: [p(10, 54), p(100, 55), p(300, 56), p(600, 110), p(850, 65)].join(";") });
  assert.deepEqual(nightOf(d), { awakeMin: 10, outMin: 0, heart: 55 });
});

test("だいたいの目安：ふつうの夜が低くなりすぎない", () => {
  const t = (sleep: number, bed: string, awake: number): number | null => scoreOf(night(D, { sleep, bed, awake })).total;
  assert.deepEqual([t(480, "22:00", 10), t(420, "22:30", 20), t(360, "23:30", 30), t(330, "0:00", 45), t(240, "1:00", 60)], [100, 97, 76, 62, 32]);
});
