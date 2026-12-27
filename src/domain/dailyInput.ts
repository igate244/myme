// src/domain/dailyInput.ts — その日のインプット（本・曲・映画・言葉）の1行（2026-12-20 夜）
//
// 日々に任意の1行。読んだ・聴いた・観た日だけ書く。保存は設定 dailyInputs（{ "YYYY-MM-DD": "…" }）。
// 調子（3段階、bodyRatings）と並べて、「調子がいまいちの日に手に取ったもの」「よく出てくるもの」を数え、
// じぶんの好きなもの一覧とつなぐ。AI（日記に聞く・じぶんの下書き・効きそうなもの）にもこの記録を渡す。
import type { DayRatings, DaySide } from "./dayRating";
import type { CollectionItem } from "./selfQA";

export type DailyInputs = Record<string, string>;
export type Ratings = Record<string, number>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const normalizeInputs = (raw: unknown): DailyInputs => {
  const out: DailyInputs = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (DATE.test(k) && typeof v === "string" && v.trim()) out[k] = v.trim().slice(0, 300);
  }
  return out;
};

/** 1行を作品ごとに分ける（「、」「,」「/」「・」改行で区切る。『』「」は外す） */
export const splitInput = (text: string): string[] =>
  [
    ...new Set(
      text
        .split(/[、,，/／\n]|・(?=\S{2,})/)
        .map((s) => s.replace(/[『』「」【】"]/g, "").trim())
        .filter((s) => s.length >= 1),
    ),
  ];

const norm = (s: string): string => s.toLowerCase().replace(/\s+/g, "");

/** 好きなもの一覧にあるもの（どちらかがどちらかを含む） */
export const matchCollection = (text: string, collection: CollectionItem[]): CollectionItem[] => {
  const parts = splitInput(text).map(norm);
  return collection.filter((c) => {
    const t = norm(c.title);
    return t.length > 0 && parts.some((p) => p.length >= 2 && (p.includes(t) || t.includes(p)));
  });
};

export interface InputCount {
  title: string;
  count: number;
  lastDate: string;
}

const countUp = (inputs: DailyInputs, dates: string[]): InputCount[] => {
  const map = new Map<string, InputCount>();
  for (const d of dates) {
    for (const title of splitInput(inputs[d] ?? "")) {
      const k = norm(title);
      const cur = map.get(k);
      if (cur) {
        cur.count += 1;
        if (d > cur.lastDate) cur.lastDate = d;
      } else map.set(k, { title, count: 1, lastDate: d });
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate));
};

export interface InputStats {
  days: number;
  /** 1・2の日（昔の調子「いまいち」も）に手に取ったもの */
  low: InputCount[];
  /** 3・4の日（昔の調子「いい」も） */
  high: InputCount[];
  all: InputCount[];
}

export const inputStats = (inputs: DailyInputs, sides: Record<string, DaySide>, limit = 10): InputStats => {
  const dates = Object.keys(inputs).sort();
  return {
    days: dates.length,
    low: countUp(inputs, dates.filter((d) => sides[d] === 1)).slice(0, limit),
    high: countUp(inputs, dates.filter((d) => sides[d] === 2)).slice(0, limit),
    all: countUp(inputs, dates).slice(0, limit),
  };
};

const RATING_WORD: Record<number, string> = { 1: "いまいち", 2: "ふつう", 3: "いい" };

/** AIに渡す説明（数を数えたもの。なければ空） */
export const statsHint = (s: InputStats): string => {
  if (s.days === 0) return "";
  const fmt = (list: InputCount[]): string => list.map((x) => `${x.title}（${x.count}回）`).join("、");
  return [
    `その日のインプット（本・曲・映画・言葉）の記録：${s.days}日分`,
    s.all.length ? `よく出てくるもの：${fmt(s.all)}` : "",
    s.low.length ? `一日が1・2（4が最高）の日に手に取ったもの：${fmt(s.low)}` : "",
    s.high.length ? `一日が3・4の日に手に取ったもの：${fmt(s.high)}` : "",
  ]
    .filter(Boolean)
    .join("\n");
};

/** 読書記録で読み終えたもの（日付 → 「『題名』、…」）。読書記録アプリから取り込んだ分 */
export type ReadingByDate = Record<string, string>;

/** インプットの集計に、読書記録で読み終えたものも混ぜる */
export const mergeReading = (inputs: DailyInputs, reading: ReadingByDate): DailyInputs => {
  const out: DailyInputs = { ...inputs };
  for (const [d, r] of Object.entries(reading)) out[d] = out[d] ? `${out[d]}、${r}` : r;
  return out;
};

/** その日のメモ（「インプット：…／読み終えた：…／一日：3/4」。なければ空） */
export const dayNote = (d: string, inputs: DailyInputs, ratings: Ratings, reading: ReadingByDate = {}, days: DayRatings = {}): string => {
  const parts: string[] = [];
  if (inputs[d]) parts.push(`インプット：${inputs[d]}`);
  if (reading[d]) parts.push(`読み終えた：${reading[d]}`);
  if (days[d]) parts.push(`その一日：${days[d]}/4`);
  if (ratings[d]) parts.push(`調子：${RATING_WORD[ratings[d]] ?? ""}`);
  return parts.join("／");
};
