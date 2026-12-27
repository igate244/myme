// src/domain/phone.ts — スマホの使用時間のデータの形と変換（v2.89、中継アプリ1.7〜）
//
// スマホの標準の使用記録 → 中継アプリ（android/ の PhoneUsage.kt・PhoneSync.kt）→ Firestore（users/{uid}/phone/{日付}）→ ここ。
// 届くのは、1日の合計・よく使ったアプリの名前と時間・寝る前1時間に使った時間だけ。1日の目標は dayGoals.ts（2026-12-27 本人の希望。前は「目標は作らない」だった）。責める言葉は付けない。
import { formatClock, shiftDate, type BodyDay } from "./body";

export type PhoneApp = { name: string; min: number };
export type PhoneDay = {
  date: string;
  /** その日に使った合計（分）。その日の始めからの記録が無い日は null */
  totalMin: number | null;
  /** 1分以上使ったアプリ、長い順（10個まで） */
  apps: PhoneApp[];
  /** どこまでの分か（ミリ秒）。その日が終わってから届いた分は翌日の0時 */
  untilMs: number | null;
  /** 寝る前の1時間に使った時間（分）と、そのとき寝た時刻とみなしたもの。起きた日に入る（睡眠と同じ） */
  bedMin: number | null;
  bedAtMs: number | null;
};
export type PhoneMap = Record<string, PhoneDay>;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const toMin = (sec: number | null): number | null => (sec === null ? null : Math.round(sec / 60));

const parseApps = (raw: unknown): PhoneApp[] => {
  if (typeof raw !== "string") return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return (list as Array<{ n?: unknown; s?: unknown } | null>)
      .flatMap((a) => {
        const min = toMin(num(a?.s));
        return typeof a?.n === "string" && a.n.trim() && min ? [{ name: a.n.trim(), min }] : [];
      })
      .sort((a, b) => b.min - a.min);
  } catch {
    return [];
  }
};

export const normalizePhoneDay = (date: string, f: Record<string, unknown> | undefined): PhoneDay => ({
  date,
  totalMin: toMin(num(f?.totalSec)),
  apps: parseApps(f?.apps),
  untilMs: num(f?.untilMs),
  bedMin: toMin(num(f?.bedSec)),
  bedAtMs: num(f?.bedAtMs),
});

/** その夜の「寝る前1時間に使った時間」（分）。中継アプリが見た寝た時刻が今の睡眠の記録とずれている間（記録が直された直後など）は出さない */
export const phoneBeforeBed = (day: BodyDay | undefined, phone: PhoneDay | undefined): number | null =>
  day?.sleepStartMs == null || phone?.bedMin == null || phone.bedAtMs === null || Math.abs(phone.bedAtMs - day.sleepStartMs) > 5 * 60_000 ? null : phone.bedMin;

/** 途中までしか届いていない日の「18:20 までの分」。1日分そろっていれば空 */
export const phoneUntil = (p: PhoneDay): string => {
  if (p.untilMs === null) return "";
  const [y, m, d] = shiftDate(p.date, 1).split("-").map(Number);
  return p.untilMs < new Date(y, m - 1, d).getTime() ? `${formatClock(p.untilMs)} までの分` : "";
};

/** 「3時間12分」「45分」 */
export const useText = (min: number): string => {
  const [h, m] = [Math.floor(min / 60), Math.round(min) % 60];
  return h === 0 ? `${m}分` : m === 0 ? `${h}時間` : `${h}時間${m}分`;
};

/** 1日分そろっている日だけの平均（途中までの今日を入れると、少なく見える）。そろった日が無ければ null */
export const phoneAverage = (days: Array<PhoneDay | undefined>): { days: number; min: number } | null => {
  const full = days.flatMap((p) => (p && p.totalMin !== null && phoneUntil(p) === "" ? [p.totalMin] : []));
  return full.length === 0 ? null : { days: full.length, min: full.reduce((a, b) => a + b, 0) / full.length };
};

/** 棒グラフのいちばん上（分）。半分の目もりも切りのいい時間になるように、2時間ごと */
export const phoneChartTop = (max: number): number => Math.max(120, Math.ceil(max / 120) * 120);
