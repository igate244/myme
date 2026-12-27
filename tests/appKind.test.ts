import assert from "node:assert/strict";
import { test } from "node:test";
import { appChoices, kindOf, normalizePhoneSkip, NO_SKIP, setKind, splitPhone, wasteMin } from "../src/domain/appKind.ts";
import type { PhoneDay } from "../src/domain/phone.ts";

const day = (totalMin: number | null, apps: Record<string, number>): PhoneDay => ({ date: "2026-12-20", totalMin, apps: Object.entries(apps).map(([name, min]) => ({ name, min })), untilMs: null, bedMin: null, bedAtMs: null });
const kinds = (list: string[], skip = NO_SKIP) => list.map((n) => kindOf(n, skip));

test("自動の分け方：表記のちがいをそろえる", () => {
  assert.deepEqual(kinds(["YouTube", "X", "Ｘ", "Threads", "Chrome", "Google Chrome", "Prime Video"]), Array(7).fill("waste"));
  assert.deepEqual(kinds(["ChatGPT", "Claude", "カメラ", "Audible", "ドライブ", "Google ドライブ", "Google Drive", "Googleマップ", "MYME", "MYME 中継"]), Array(10).fill("fine"));
});

test("自動の分け方：短い名前や似た名前を取り違えない。知らないアプリは決めない", () => {
  assert.deepEqual(kinds(["Xperia ホーム", "Excel", "Xbox", "X線ノート", "YouTube Music", "YouTube Studio", "Google", "ドライブレコーダー", "LINE", "知らないゲーム", ""]), Array(11).fill(null));
});

test("本人が選んだ分け方が、いつも勝つ", () => {
  let skip = setKind(NO_SKIP, "YouTube", "fine");
  skip = setKind(skip, "知らないゲーム", "waste");
  assert.deepEqual(kinds(["YouTube", "知らないゲーム", "X"], skip), ["fine", "waste", "waste"]);
  assert.deepEqual(setKind(skip, "YouTube", "waste"), { apps: [], waste: ["知らないゲーム", "YouTube"] });
});

test("前の「数えないアプリ」の設定は、そのまま数えないになる。おかしな値は読まない", () => {
  assert.deepEqual(normalizePhoneSkip({ apps: ["地図", "地図", "", 3] }), { apps: ["地図"], waste: [] });
  assert.deepEqual(normalizePhoneSkip({ apps: ["a"], waste: ["a", "b"] }), { apps: ["a"], waste: ["b"] });
  for (const x of [undefined, null, [], { apps: "x", waste: 1 }]) assert.equal(normalizePhoneSkip(x), NO_SKIP);
});

test("1日の内訳：名前の届かない分は「そのほか」で、数えない", () => {
  const d = day(200, { YouTube: 80, カメラ: 20, 知らないゲーム: 30 });
  assert.deepEqual(splitPhone(d, NO_SKIP), { waste: 80, fine: 20, unknown: 30, rest: 70 });
  assert.equal(wasteMin(d, setKind(NO_SKIP, "知らないゲーム", "waste")), 110);
  assert.deepEqual([wasteMin(undefined, NO_SKIP), wasteMin(day(null, {}), NO_SKIP), wasteMin(day(120, {}), NO_SKIP), wasteMin(day(0, {}), NO_SKIP)], [null, null, null, 0]);
  assert.equal(splitPhone(day(100, { YouTube: 61, カメラ: 40 }), NO_SKIP)?.rest, 0); // 1分ずつの丸めで合計を超えても、マイナスにしない
});

test("選べるアプリ：長い順。もう選んだものは、最近使っていなくても出す", () => {
  const phone = { "2026-12-20": day(60, { 地図: 10, 動画: 50 }) };
  assert.deepEqual(appChoices(phone, { apps: ["カメラ", "地図"], waste: ["前のゲーム"] }), ["動画", "地図", "前のゲーム", "カメラ"]);
});
