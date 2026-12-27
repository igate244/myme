import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { shiftDate } from "../src/domain/body.ts";
import { ASK_SOURCES } from "../src/domain/askSources.ts";
import { compareSwitch, fixTheme, isOn, newTheme, normalizeSwitches, NO_SWITCHES, oneMark, onCount, packSwitches, pastThemes, setDay, themesOn, putTheme, type DaySwitches } from "../src/domain/switches.ts";

const T = "2026-12-27";
const at = (i: number): string => shiftDate(T, -i);
const A = { mark: "◆", name: "" };
const B = { mark: "●", name: "" };
const none = { mood: () => null, day: () => null, condition: () => null, sleep: () => null, score: () => null };
const marks = (s: DaySwitches, d: string): string => themesOn(s, d).map((t) => t.mark).join("");

test("押すと付き、もう一度で消える。ほかのスイッチはそのまま", () => {
  let s = setDay(setDay(NO_SWITCHES, T, 1, true), T, 2, true);
  assert.deepEqual(s.days, { [T]: [1, 2] });
  s = setDay(s, T, 1, false);
  assert.ok(!isOn(s, T, 1) && isOn(s, T, 2));
  assert.deepEqual(setDay(s, T, 2, false).days, {});
});

test("別のテーマに変えると、前の記録は分けて残り、過去の日には前の印が出る。戻すと続きから使える", () => {
  let s = newTheme(NO_SWITCHES, 0, A, at(20));
  for (const i of [18, 12, 11]) s = setDay(s, at(i), 1, true);
  s = newTheme(s, 0, B, at(10));
  s = setDay(s, at(5), 2, true);
  assert.equal(marks(s, at(11)) + marks(s, at(10)) + marks(s, at(30)), "◆●◆"); // 使い始める前の日は、はじめのテーマ
  assert.equal(onCount(s, 1), 3);
  assert.deepEqual(pastThemes(s, T).map((t) => t.id), [1]);
  s = putTheme(s, 0, 1, at(3));
  assert.equal(marks(s, at(4)) + marks(s, T), "●◆");
  assert.equal(onCount(s, 1), 3);
  // オフに数えるのは、そのテーマを使っていた間だけ（はじめの11〜20日前と、戻した後の4日。オンの3日はのぞく）
  const c = compareSwitch(s, 1, { ...none, mood: () => 2 }, T);
  assert.deepEqual([c.on, c.off], [3, 11]);
});

test("直すだけなら、記録はそのまま続く", () => {
  let s = setDay(newTheme(NO_SWITCHES, 2, A, at(5)), at(4), 1, true);
  s = fixTheme(s, 1, { mark: "★", name: "" });
  assert.equal(marks(s, at(4)), "★");
  assert.equal(onCount(s, 1), 1);
  assert.equal(s.themes.length, 1);
});

test("枠を使わなくしても記録は残る。その日のうちにやめた、使っていないテーマは残さない", () => {
  let s = setDay(newTheme(NO_SWITCHES, 0, A, at(5)), at(4), 1, true);
  s = newTheme(s, 0, B, T);
  s = putTheme(s, 0, 0, T);
  assert.equal(marks(s, T), "");
  assert.equal(marks(s, at(1)), "◆");
  assert.deepEqual(s.themes.map((t) => t.id), [1]);
  assert.deepEqual(putTheme(s, 0, 1, T).slots[0], [{ from: at(5), theme: 1 }]);
});

test("保存の形（配列の中に配列が無い）から元に戻る。読めない形は落とす。印は1文字だけ", () => {
  const s = setDay(newTheme(newTheme(NO_SWITCHES, 0, A, at(9)), 3, B, at(2)), T, 2, true);
  assert.deepEqual(normalizeSwitches(JSON.parse(JSON.stringify(packSwitches(s)))), s);
  assert.deepEqual(normalizeSwitches(null), NO_SWITCHES);
  assert.deepEqual(normalizeSwitches({ themes: [{ id: 1, mark: "★★" }, { id: 2, mark: "" }], slots: { 0: [{ from: "いつか", theme: 1 }, { from: T, theme: 9 }] }, days: { [T]: [1, 9, "x"], bad: [1] } }), { themes: [{ id: 1, mark: "★", name: "" }], slots: [[], [], [], []], days: { [T]: [1] } });
  assert.equal(oneMark(" 👨‍👩‍👧と"), "👨‍👩‍👧");
});

test("その日とその夜から次の日の両方をくらべる。はっきりした差だけを差と言う", () => {
  let s = newTheme(NO_SWITCHES, 0, A, at(39));
  for (let i = 1; i < 40; i += 3) s = setDay(s, at(i), 1, true);
  const jitter = (d: string): number => (Number(d.slice(8)) * 7) % 11;
  const c = compareSwitch(s, 1, { ...none, sleep: (d) => (isOn(s, shiftDate(d, -1), 1) ? 360 : 400) + jitter(d), mood: () => 2, day: (d) => 2 + (Number(d.slice(8)) % 2), condition: (d) => 70 + jitter(d) }, T);
  assert.deepEqual([c.on, c.off, c.ready], [13, 27, true]);
  const row = Object.fromEntries(c.rows.map((r) => [r.key, r]));
  assert.equal(c.top?.key, "sleep");
  assert.ok(Math.abs((row.sleep.on ?? 0) - (row.sleep.off ?? 0) + 40) < 4);
  assert.deepEqual([row.mood.state, row.nextMood.state, row.day.state, row.condition.state, row.score.state], ["same", "same", "same", "same", "few"]);
});

test("オフは、体調か一日を付けた日だけ。少ないうちは数字を出さない", () => {
  const rated = new Set([at(1), at(2), at(20)]);
  const facts = { ...none, sleep: () => 400, mood: (d: string) => (rated.has(d) ? 2 : null) };
  let s = setDay(newTheme(NO_SWITCHES, 0, A, at(5)), at(3), 1, true);
  const c = compareSwitch(s, 1, facts, T);
  assert.deepEqual([c.on, c.off, c.ready, c.top], [1, 2, false, null]);
  assert.ok(c.rows.every((r) => r.on === null && r.off === null));
  s = setDay(s, at(21), 1, true); // 使い始める前にさかのぼって付けたら、その日から数える
  assert.equal(compareSwitch(s, 1, facts, T).off, 3);
});

test("AI・朝のToDo・ウィジェットには渡さない", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const src = path.join(root, "src");
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [path.join(dir, f.name)] : []));
  // スイッチの記録を読んでよいファイルは、これだけ。増やすときは、外へ送る所でないことを確かめる
  const ok = ["domain/switches.ts", "domain/backup.ts", "domain/askSources.ts", "store/queries.ts", "store/recordStore.ts", "components/SwitchSettingsCard.tsx", "components/hibi/DayRow.tsx", "components/body/SwitchCard.tsx"];
  const users = files(src).filter((f) => /daySwitches|\/switches"|changeSwitches/.test(readFileSync(f, "utf8"))).map((f) => path.relative(src, f).split(path.sep).join("/"));
  assert.deepEqual(users.sort(), [...ok].sort());
  for (const f of ok.filter((x) => x.startsWith("components"))) assert.doesNotMatch(readFileSync(path.join(src, f), "utf8"), /gemini|askSelf|fetch\(/i, f);
  assert.equal(ASK_SOURCES.find((x) => x.store === "settings/daySwitches")?.how, "never");
  assert.doesNotMatch(readFileSync(path.join(root, "functions/index.js"), "utf8"), /daySwitches/);
});
