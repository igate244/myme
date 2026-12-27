// src/domain/switches.ts — 1日ごとに付ける、自分だけのスイッチ4つ（2026-12-27 本人「任意を4つで、テーマは変えられる」）
//
// ・何のスイッチかは本人しか知らない。コード・試験・更新の説明・見本の記録・画面に、中身や名前の例を書かないこと（このリポジトリは公開）。
// ・画面に出すのは本人が決めた印（1文字）だけ。名前は書かなくてもよく、書いた分も設定の中だけに出す。
// ・AI・朝のToDo・ウィジェットには渡さない（tests/switches.test.ts で確かめている）。
//
// 保存は設定 daySwitches の1つだけ：
//   themes … テーマ（印・名前）。枠のテーマを変えても消さない。記録はテーマごとなので、混ざらないし、戻せばまた続きから使える
//   slots  … 4つの枠それぞれの、いつからどのテーマか（theme 0 は使っていない）
//   days   … { "YYYY-MM-DD": オンにしたテーマの番号 }。オフの日は書かない
import { shiftDate } from "./body";

export const SLOTS = [0, 1, 2, 3] as const;
export type Theme = { id: number; mark: string; name: string };
export type SlotSpan = { from: string; theme: number };
export type DaySwitches = { themes: Theme[]; slots: SlotSpan[][]; days: Record<string, number[]> };
export const NO_SWITCHES: DaySwitches = { themes: [], slots: [[], [], [], []], days: {} };
export const SWITCH_MARKS = ["◆", "●", "▲", "■", "★"];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isId = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** はじめの1文字だけ（絵文字は、つながったままで1文字） */
export const oneMark = (text: string): string => [...new Intl.Segmenter("ja", { granularity: "grapheme" }).segment(text.trim())][0]?.segment ?? "";

/** Firestore は配列の中に配列を入れられないので、枠は { "0": [...], … } で持つ */
export const packSwitches = (s: DaySwitches): unknown => ({ themes: s.themes, slots: Object.fromEntries(s.slots.map((x, i) => [i, x])), days: s.days });
export const normalizeSwitches = (raw: unknown): DaySwitches => {
  const r = obj(raw);
  const themes = list(r.themes).flatMap((x) => {
    const t = obj(x);
    const mark = typeof t.mark === "string" ? oneMark(t.mark) : "";
    return isId(t.id) && mark ? [{ id: t.id, mark, name: typeof t.name === "string" ? t.name.slice(0, 60) : "" }] : [];
  });
  const known = new Set(themes.map((t) => t.id));
  const slots = SLOTS.map((i) =>
    list(obj(r.slots)[i])
      .flatMap((x) => {
        const p = obj(x);
        return typeof p.from === "string" && DATE.test(p.from) && (p.theme === 0 || known.has(p.theme as number)) ? [{ from: p.from, theme: p.theme as number }] : [];
      })
      .sort((a, b) => (a.from < b.from ? -1 : 1)),
  );
  const days = Object.fromEntries(
    Object.entries(obj(r.days)).flatMap(([d, v]) => {
      const ids = [...new Set(list(v).filter(isId))].filter((id) => known.has(id));
      return DATE.test(d) && ids.length ? [[d, ids]] : [];
    }),
  );
  return { themes, slots, days };
};

/** その日にその枠で使っていたテーマ。使い始める前の日は、はじめのテーマ（さかのぼって付けられるように） */
export const themeAt = (s: DaySwitches, slot: number, date: string): Theme | null => {
  const spans = s.slots[slot];
  const span = [...spans].reverse().find((p) => p.from <= date) ?? spans[0];
  return s.themes.find((t) => t.id === span?.theme) ?? null;
};
/** その日の行に出すテーマ（使っている枠だけ、枠の順） */
export const themesOn = (s: DaySwitches, date: string): Theme[] => SLOTS.map((i) => themeAt(s, i, date)).filter((t): t is Theme => t !== null);
export const isOn = (s: DaySwitches, date: string, theme: number): boolean => s.days[date]?.includes(theme) ?? false;

export const setDay = (s: DaySwitches, date: string, theme: number, on: boolean): DaySwitches => {
  const ids = (s.days[date] ?? []).filter((id) => id !== theme);
  const { [date]: _, ...rest } = s.days;
  return { ...s, days: on || ids.length ? { ...rest, [date]: on ? [...ids, theme] : ids } : rest };
};
/** 印や名前を直すだけ。記録はそのまま続く */
export const fixTheme = (s: DaySwitches, id: number, patch: { mark: string; name: string }): DaySwitches => ({ ...s, themes: s.themes.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
/** 枠のテーマを today から替える（0 で使わない）。前のテーマと、その記録は残る */
export const putTheme = (s: DaySwitches, slot: number, theme: number, today: string): DaySwitches => {
  const before = s.slots[slot].filter((p) => p.from < today);
  const spans = (before[before.length - 1]?.theme ?? 0) === theme ? before : [...before, { from: today, theme }];
  const next = { ...s, slots: s.slots.map((x, i) => (i === slot ? spans : x)) };
  // その日のうちに作ってやめた、一度も使っていないテーマは残さない
  const used = new Set([...next.slots.flat().map((p) => p.theme), ...Object.values(s.days).flat()]);
  return { ...next, themes: s.themes.filter((t) => used.has(t.id)) };
};
/** 新しいテーマを作って、枠に入れる */
export const newTheme = (s: DaySwitches, slot: number, made: { mark: string; name: string }, today: string): DaySwitches => {
  const id = Math.max(0, ...s.themes.map((t) => t.id)) + 1;
  return putTheme({ ...s, themes: [...s.themes, { id, ...made }] }, slot, id, today);
};
/** 今はどの枠でも使っていない、前のテーマ */
export const pastThemes = (s: DaySwitches, today: string): Theme[] => {
  const now = new Set(themesOn(s, today).map((t) => t.id));
  return s.themes.filter((t) => !now.has(t.id));
};
export const onCount = (s: DaySwitches, theme: number): number => Object.values(s.days).filter((ids) => ids.includes(theme)).length;

/* ------------------------------------------------------------ オンの日とオフの日 */

/** どちらもこれだけの日数がそろうまで、数字を出さない（偶然の差を見せない） */
export const SWITCH_NEED = 7;
/** 今日の体調・一日・コンディション／その夜の睡眠と、次の日の体調。朝にすることも夜にすることもあるので、いつも両方出す */
export type SwitchRowKey = "mood" | "day" | "condition" | "sleep" | "score" | "nextMood";
/** few＝日数が足りない、same＝ほとんど同じ、vague＝差はあるが、たまたまかもしれない、diff＝はっきり差がある。weight は、ぶれとくらべた差の大きさ */
export type SwitchRow = { key: SwitchRowKey; on: number | null; off: number | null; state: "few" | "same" | "vague" | "diff"; weight: number };
export type SwitchCompare = { on: number; off: number; ready: boolean; rows: SwitchRow[]; top: SwitchRow | null };
export type SwitchFacts = Record<"mood" | "day" | "condition" | "sleep" | "score", (date: string) => number | null>;

/** これより小さい差は、差と言わない */
const GAP: Record<SwitchRowKey, number> = { mood: 0.2, day: 0.2, condition: 3, sleep: 15, score: 3, nextMood: 0.2 };
/** 差が、平均のぶれの何倍あれば「ちがう」と言うか。くらべる所が多いので、きびしめ */
const SURE = 2.6;
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const wobble = (xs: number[]): number => {
  const m = mean(xs);
  return xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1) / xs.length;
};

/**
 * オンの日とオフの日。オフに数えるのは、そのテーマを使っていた間で、体調か一日を付けた日だけ（付け忘れの日を混ぜない）。
 * 夜の睡眠は、次の朝の日付に付いている記録（d の夜 ＝ d の次の日）。
 */
export const compareSwitch = (s: DaySwitches, theme: number, facts: SwitchFacts, today: string): SwitchCompare => {
  const on = Object.keys(s.days).filter((d) => d <= today && isOn(s, d, theme)).sort();
  const inUse = (d: string): boolean => SLOTS.some((i) => themeAt(s, i, d)?.id === theme && (d >= s.slots[i][0].from || (on[0] !== undefined && d >= on[0])));
  const first = [...s.slots.flat().filter((p) => p.theme === theme).map((p) => p.from), ...on.slice(0, 1)].sort()[0] ?? today;
  const off: string[] = [];
  for (let d = first; d <= today; d = shiftDate(d, 1)) if (!isOn(s, d, theme) && inUse(d) && (facts.mood(d) !== null || facts.day(d) !== null)) off.push(d);
  const next = (f: (date: string) => number | null) => (d: string) => f(shiftDate(d, 1));
  const read: Record<SwitchRowKey, (d: string) => number | null> = { mood: facts.mood, day: facts.day, condition: facts.condition, sleep: next(facts.sleep), score: next(facts.score), nextMood: next(facts.mood) };
  const rows = (Object.keys(read) as SwitchRowKey[]).map((key): SwitchRow => {
    const [a, b] = [on, off].map((l) => l.map(read[key]).filter((v): v is number => v !== null));
    if (a.length < SWITCH_NEED || b.length < SWITCH_NEED) return { key, on: null, off: null, state: "few", weight: 0 };
    const gap = Math.abs(mean(a) - mean(b));
    const weight = gap / Math.max(1e-9, Math.sqrt(wobble(a) + wobble(b)));
    return { key, on: mean(a), off: mean(b), state: gap < GAP[key] ? "same" : weight > SURE ? "diff" : "vague", weight };
  });
  const top = rows.filter((r) => r.state === "diff").sort((x, y) => y.weight - x.weight)[0] ?? null;
  return { on: on.length, off: off.length, ready: rows.some((r) => r.state !== "few"), rows, top };
};
