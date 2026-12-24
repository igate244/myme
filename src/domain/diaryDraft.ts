// src/domain/diaryDraft.ts — 日記の下書き（書いている途中で閉じても続きから。端末の localStorage に置く）
//
// 新しい日記の下書きは日付ごとに分ける（前は全部で1つだったので、昨日の書きかけが別の日の日記に出てきた：2026-12-25）。
import type { DiaryEntry } from "./models";

export interface Draft {
  date: string;
  text: string;
  tags: string[];
  place: string;
  temp?: number;
  photos: string[];
  at: number;
}

export const DRAFT_PREFIX = "myme.diaryDraft:";
/** 日付ごとに分ける前の、新しい日記の下書き */
const OLD_NEW = `${DRAFT_PREFIX}new`;
const keyOf = (entry: DiaryEntry | null, date: string): string => (entry ? `${DRAFT_PREFIX}${entry.id}` : `${OLD_NEW}:${date}`);

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

const load = (key: string): Draft | null => {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null") as Partial<Draft> | null;
    if (!v || typeof v.text !== "string" || typeof v.date !== "string") return null;
    return { date: v.date, text: v.text, tags: strings(v.tags), place: v.place ?? "", temp: typeof v.temp === "number" ? v.temp : undefined, photos: strings(v.photos), at: v.at ?? 0 };
  } catch {
    return null;
  }
};

/** その日記（新しい日記なら、その日付）の下書き。もう書いてある中身と同じなら無いものとして扱う */
export const readDraft = (entry: DiaryEntry | null, date: string): Draft | null => {
  if (entry) {
    const v = load(keyOf(entry, date));
    const same = v && v.text === entry.text && v.photos.join() === (entry.photos ?? []).join() && v.date === entry.date;
    return same ? null : v;
  }
  const old = load(OLD_NEW);
  const v = load(keyOf(null, date)) ?? (old?.date === date ? old : null);
  return v && (v.text.trim() || v.photos.length > 0) ? v : null;
};

export const writeDraft = (entry: DiaryEntry | null, date: string, draft: Draft): void => {
  try {
    localStorage.setItem(keyOf(entry, date), JSON.stringify(draft));
  } catch {
    /* 控えられなくても書ける */
  }
};

export const clearDraft = (entry: DiaryEntry | null, date: string): void => {
  try {
    if (!entry && load(OLD_NEW)?.date === date) localStorage.removeItem(OLD_NEW);
    localStorage.removeItem(keyOf(entry, date));
  } catch {
    /* 消せなくても困らない */
  }
};
