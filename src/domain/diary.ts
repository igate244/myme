// src/domain/diary.ts — 日記（10年日記の書き出しの読み取り・並べ方）。テスト済みの純粋関数
//
// 10年日記の書き出し（テキスト）の形：
//   1件ごとに「=====…」の行で区切り。1行目「YYYY/MM/DD 令和N年 」、
//   2行目に「県 市  13℃」（場所と気温）があることがあり、その次に「#人生 #旅行」のようなタグだけの行があることがある。残りが本文。
// 写真・書いた時刻・天気のマークは書き出しに入っていない。
import { hasWords, wordsOf, type WordMode } from "./search";
import type { DiaryEntry } from "./models";

const SEP = /\r?\n=+\r?\n/;
const HEAD = /^(\d{4})\/(\d{2})\/(\d{2})\b/;
const PLACE = /^(.*?)\s*(-?\d+(?:\.\d+)?)℃\s*$/;
const TAGS = /^(\s*#\S+)+\s*$/;
/** 気温のない場所だけの行（「福岡県 福岡市」） */
const PLACE_ONLY = /^\S{2,5}[都道府県]\s+\S{1,8}[市区町村郡]\s*$/;

/** 書き出しを読む。id は「10n-日付-その日の何件目」なので、何回取り込んでも同じ日記は同じ id になる */
export const parseTenNikki = (text: string, now = Date.now()): DiaryEntry[] => {
  const blocks = text.replace(/^\uFEFF/, "").split(SEP);
  const perDay = new Map<string, number>();
  const out: DiaryEntry[] = [];
  // 書き出しは新しい順。同じ日に2件あるときの順番を保つため、古い順に読む
  for (const raw of [...blocks].reverse()) {
    const lines = raw.replace(/^\s*\n/, "").split(/\r?\n/);
    const m = HEAD.exec(lines[0] ?? "");
    if (!m) continue;
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    let i = 1;
    const skipBlank = (): void => {
      while (i < lines.length && lines[i].trim() === "") i += 1;
    };
    skipBlank();
    let place: string | undefined;
    let temp: number | undefined;
    let tags: string[] = [];
    const pm = lines[i] !== undefined ? PLACE.exec(lines[i]) : null;
    if (pm && lines[i].length <= 60) {
      const p = pm[1].replace(/\bnull\b/g, "").replace(/\s+/g, " ").trim();
      if (p) place = p;
      temp = Number(pm[2]);
      i += 1;
      skipBlank();
    } else if (lines[i] !== undefined && PLACE_ONLY.test(lines[i])) {
      place = lines[i].replace(/\s+/g, " ").trim();
      i += 1;
      skipBlank();
    }
    if (lines[i] !== undefined && TAGS.test(lines[i])) {
      tags = [...new Set(lines[i].trim().split(/\s+/).map((t) => t.replace(/^#/, "")).filter(Boolean))];
      i += 1;
    }
    const body = lines.slice(i).join("\n").replace(/\s+$/, "");
    const n = perDay.get(date) ?? 0;
    perDay.set(date, n + 1);
    const e: DiaryEntry = { id: `10n-${date}-${n}`, date, text: body, tags, source: "10nikki", createdAt: now, updatedAt: now };
    if (place) e.place = place;
    if (temp !== undefined && Number.isFinite(temp)) e.temp = temp;
    out.push(e);
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
};

/** 取り込み：同じ id があってもMYMEで直したものは残す。写真は今のを残す */
export const mergeImport = (current: DiaryEntry[], incoming: DiaryEntry[]): { next: DiaryEntry[]; added: number; updated: number; kept: number } => {
  const map = new Map(current.map((e) => [e.id, e]));
  let added = 0;
  let updated = 0;
  let kept = 0;
  for (const e of incoming) {
    const old = map.get(e.id);
    if (!old) {
      map.set(e.id, e);
      added += 1;
    } else if (old.edited) {
      kept += 1;
    } else if (old.text !== e.text || old.tags.join() !== e.tags.join() || old.place !== e.place || old.temp !== e.temp) {
      const merged: DiaryEntry = { ...e, createdAt: old.createdAt, updatedAt: e.updatedAt };
      if (old.photos) merged.photos = old.photos;
      map.set(e.id, merged);
      updated += 1;
    }
  }
  return { next: [...map.values()], added, updated, kept };
};

/** 月ごとにまとめる（クラウドの置き方） */
export const byMonth = (entries: DiaryEntry[]): Map<string, DiaryEntry[]> => {
  const map = new Map<string, DiaryEntry[]>();
  for (const e of entries) {
    const k = e.date.slice(0, 7);
    map.set(k, [...(map.get(k) ?? []), e]);
  }
  return map;
};

/** 同じ月日の日記（新しい年から）。10年日記の「10年」 */
export const sameDay = (entries: DiaryEntry[], date: string): DiaryEntry[] =>
  entries.filter((e) => e.date.slice(5) === date.slice(5)).sort((a, b) => b.date.localeCompare(a.date) || a.createdAt - b.createdAt);

/** 言葉とタグで探す（言葉はスペース区切り。mode：全部ふくむか、どれかふくむか） */
export const searchDiary = (entries: DiaryEntry[], words: string, tag: string | null, mode: WordMode = "all"): DiaryEntry[] => {
  const ws = wordsOf(words);
  return entries
    .filter((e) => (!tag || e.tags.includes(tag)) && hasWords(e.place ? `${e.text}\n${e.place}` : e.text, ws, mode))
    .sort((a, b) => b.date.localeCompare(a.date));
};

/** 使われているタグ（多い順） */
export const tagCounts = (entries: DiaryEntry[]): Array<{ tag: string; count: number }> => {
  const m = new Map<string, number>();
  for (const e of entries) for (const t of e.tags) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag, count]) => ({ tag, count }));
};

/**
 * その日の日記に写真をつける（同じ写真は二重につけない）。日記が無い日は写真だけの日記を作る。
 * 一つの日に日記がいくつかあるときは、いちばん先に書いたものにつける。
 * 戻り値は変えた・作った日記（変わらなければ null）
 */
export const attachPhotos = (entries: DiaryEntry[], date: string, refs: string[], now: number): DiaryEntry | null => {
  const sameDate = entries.filter((e) => e.date === date).sort((a, b) => a.createdAt - b.createdAt);
  const target = sameDate[0];
  if (!target) {
    if (refs.length === 0) return null;
    const t = new Date(`${date}T12:00:00`).getTime();
    return { id: `10p-${date}`, date, text: "", tags: [], photos: [...new Set(refs)], source: "10nikki", createdAt: t, updatedAt: now };
  }
  const have = new Set(target.photos ?? []);
  const add = refs.filter((r) => !have.has(r));
  if (add.length === 0) return null;
  return { ...target, photos: [...(target.photos ?? []), ...new Set(add)], updatedAt: now };
};

/** 文字数（改行と空白は数えない。絵文字なども1文字） */
export const charCount = (text: string): number => [...text.replace(/\s/g, "")].length;

export interface DiaryStats {
  entries: number;
  days: number;
  chars: number;
  photos: number;
  tags: number;
  places: number;
  first: string | null;
  last: string | null;
  avgChars: number;
  longest: { date: string; chars: number } | null;
  byYear: Array<{ year: string; entries: number; days: number; chars: number; photos: number }>;
  /** 年 → 12か月それぞれの書いた日数 */
  monthDays: Map<string, number[]>;
  topTags: Array<{ name: string; count: number }>;
  topPlaces: Array<{ name: string; count: number }>;
}

/** 日記の分析（10年日記のホームにあった数字＋年ごと・月ごと・タグ・場所） */
export const diaryStats = (entries: DiaryEntry[]): DiaryStats => {
  const dates = new Set<string>();
  const years = new Map<string, { entries: number; days: Set<string>; chars: number; photos: number }>();
  const monthSets = new Map<string, Array<Set<string>>>();
  const places = new Map<string, number>();
  let chars = 0;
  let photos = 0;
  let longest: { date: string; chars: number } | null = null;
  let withText = 0;
  for (const e of entries) {
    const c = charCount(e.text);
    chars += c;
    if (c > 0) withText += 1;
    photos += e.photos?.length ?? 0;
    dates.add(e.date);
    if (!longest || c > longest.chars) longest = { date: e.date, chars: c };
    const y = e.date.slice(0, 4);
    const yr = years.get(y) ?? { entries: 0, days: new Set<string>(), chars: 0, photos: 0 };
    yr.entries += 1;
    yr.days.add(e.date);
    yr.chars += c;
    yr.photos += e.photos?.length ?? 0;
    years.set(y, yr);
    const ms = monthSets.get(y) ?? Array.from({ length: 12 }, () => new Set<string>());
    ms[Number(e.date.slice(5, 7)) - 1]?.add(e.date);
    monthSets.set(y, ms);
    if (e.place) {
      const p = e.place.replace(/^null\s*/, "").trim();
      if (p) places.set(p, (places.get(p) ?? 0) + 1);
    }
  }
  const sorted = [...dates].sort();
  const tags = tagCounts(entries);
  return {
    entries: entries.length,
    days: dates.size,
    chars,
    photos,
    tags: tags.length,
    places: places.size,
    first: sorted[0] ?? null,
    last: sorted[sorted.length - 1] ?? null,
    avgChars: withText > 0 ? Math.round(chars / withText) : 0,
    longest: longest && longest.chars > 0 ? longest : null,
    byYear: [...years.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([year, v]) => ({ year, entries: v.entries, days: v.days.size, chars: v.chars, photos: v.photos })),
    monthDays: new Map([...monthSets.entries()].map(([y, ms]) => [y, ms.map((s) => s.size)])),
    topTags: tags.slice(0, 15).map((t) => ({ name: t.tag, count: t.count })),
    topPlaces: [...places.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10).map(([name, count]) => ({ name, count })),
  };
};

/**
 * 同じ日の日記に足す（2026-12-21：同じ日に日記が2つできないように）。
 * もとの日記の id・作った日時は残し、文は空行をはさんで後ろに足す（同じ文がもう入っていれば足さない）。写真・タグは合わせる。
 */
export const mergeIntoDay = (add: DiaryEntry, into: DiaryEntry, now = Date.now()): DiaryEntry => {
  const a = add.text.trim();
  const base = into.text.replace(/\s+$/, "");
  const text = !a || base.includes(a) ? into.text : base ? `${base}\n\n${a}` : a;
  const photos = [...new Set([...(into.photos ?? []), ...(add.photos ?? [])])];
  const out: DiaryEntry = {
    ...into,
    text,
    tags: [...new Set([...into.tags, ...add.tags])],
    updatedAt: now,
    ...(photos.length ? { photos } : {}),
    ...(into.place ? {} : add.place ? { place: add.place, ...(add.temp !== undefined ? { temp: add.temp } : {}) } : {}),
  };
  if (into.source === "10nikki") out.edited = true;
  return out;
};
