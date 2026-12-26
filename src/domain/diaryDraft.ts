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

/**
 * 下書きを、今の日記に合わせる。下書きのあとに日記が保存されていたら（別の画面で書いた分など）、
 * 古い文で上書きしないように今の文を残し、下書きにだけある文・写真・タグを足す（2026-12-26）
 */
export const settleDraft = (draft: Draft | null, entry: DiaryEntry | null, resolve: (ref: string) => string = (r) => r): Draft | null => {
  if (!draft) return null;
  if (!entry || draft.at >= entry.updatedAt) return draft;
  const mine = draft.text.trim();
  const now = entry.text.trim();
  const text = !mine || now.includes(mine) ? entry.text : mine.includes(now) ? draft.text : `${now}\n\n${mine}`;
  const photos = [...new Set([...(entry.photos ?? []), ...draft.photos].map(resolve))];
  const tags = [...new Set([...entry.tags, ...draft.tags])];
  if (text === entry.text && photos.length === (entry.photos ?? []).length && tags.length === entry.tags.length) return null;
  return {
    ...draft,
    date: entry.date,
    text,
    tags,
    place: entry.place ?? draft.place,
    temp: entry.place ? entry.temp : draft.temp,
    photos,
  };
};

/** 書いてある日記に、まだ入っていない下書きの分（無ければ null）。日記の下に知らせる */
export const draftLeft = (entry: DiaryEntry, resolve: (ref: string) => string = (r) => r): { photos: string[]; text: boolean } | null => {
  const d = settleDraft(readDraft(entry, entry.date), entry, resolve);
  if (!d) return null;
  const have = new Set((entry.photos ?? []).map(resolve));
  const photos = [...new Set(d.photos.map(resolve))].filter((r) => !have.has(r));
  const text = d.text.trim() !== entry.text.trim();
  return photos.length > 0 || text ? { photos, text } : null;
};

/**
 * その日の日記がもうあるのに「新しい日記」の下書きが残っていたら、その日記の下書きに移す（移したら true）。
 * 日記があると「新しい日記」の画面は開かないので、そのままだと誰にも見えない。
 */
export const adoptNewDraft = (entry: DiaryEntry, resolve: (ref: string) => string = (r) => r): boolean => {
  const loose = readDraft(null, entry.date);
  if (!loose) return false;
  const mine = settleDraft(readDraft(entry, entry.date), entry, resolve);
  const base: DiaryEntry = mine ? { ...entry, text: mine.text, tags: mine.tags, photos: mine.photos } : entry;
  const next = settleDraft({ ...loose, at: 0 }, { ...base, updatedAt: 1 }, resolve) ?? mine;
  if (next) writeDraft(entry, entry.date, { ...next, at: Date.now() });
  clearDraft(null, entry.date);
  return true;
};

/** 端末に残っている下書き全部の写真 */
export const draftPhotos = (): string[] => {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(DRAFT_PREFIX)) out.push(...(load(k)?.photos ?? []));
    }
  } catch {
    /* 読めなければ、分かった分だけ */
  }
  return out;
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
