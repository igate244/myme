// src/domain/readingLog.ts — 自作の読書記録アプリのデータを取り込む（2026-12-20 夜、本人「手動でいいから取り込めない？」）
//
// 読書記録アプリ（igate244/reading-log）は変えない。そちらの設定の「JSON をエクスポート」で出したファイル、
// またはドライブの「読書記録アプリ」フォルダの reading-log_latest.json を、MYMEで選んで取り込む（押したときだけ）。
// 取り込むのは読み終えた本・漫画だけ。表紙画像は入れない。取り込み直すと前の分と入れかわる。
// つなぐ先：日々（その日に読み終えたもの）・インプットの記録・日記に聞く・作戦会議・じぶんの好きなもの（本・漫画）。
// 保存は users/{uid}/readingLog/{本の id}（本人の Firestore だけ）。

export interface ReadFinish {
  /** 読み終えた日 YYYY-MM-DD */
  date: string;
  /** シリーズのとき読んだ巻数 */
  volumes?: number;
}

export interface ReadBook {
  id: string;
  title: string;
  kind: "book" | "comic";
  authors: string[];
  /** Audible・電子書籍・紙の本 */
  format?: string;
  /** シリーズ名（1冊ずつまとめたシリーズのとき） */
  series?: string;
  finishes: ReadFinish[];
  /** 総合評価 0〜100 */
  score?: number;
  tags: string[];
  /** 感想（新しいものから、まとめて400字まで） */
  note?: string;
  /** 引用（3つまで） */
  quotes: string[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const FORMAT: Record<string, string> = { audible: "Audible", ebook: "電子書籍", paper: "紙の本" };

type Row = Record<string, unknown>;
const rows = (v: unknown): Row[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Row[]) : []);
const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export class ReadingImportError extends Error {}

/** 読書記録アプリのバックアップ（JSON）を、MYMEで使う形にする */
export const parseReadingBackup = (text: string): ReadBook[] => {
  let raw: Row;
  try {
    raw = JSON.parse(text) as Row;
  } catch {
    throw new ReadingImportError("JSONとして読めなかった。読書記録アプリの「JSON をエクスポート」で出したファイルを選んでね");
  }
  if (raw?.format !== "reading-log-backup" || !raw.tables || typeof raw.tables !== "object") {
    throw new ReadingImportError("読書記録アプリのバックアップではないみたい");
  }
  const t = raw.tables as Row;
  const authors = new Map(rows(t.authors).map((a) => [str(a.id), str(a.name)]));
  const tags = new Map(rows(t.tags).map((a) => [str(a.id), str(a.name)]));
  const series = new Map(rows(t.seriesGroups).map((s) => [str(s.id), str(s.name)]));
  const group = <K>(list: Row[], key: (r: Row) => K): Map<K, Row[]> => {
    const m = new Map<K, Row[]>();
    for (const r of list) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
    return m;
  };
  const bookAuthors = group(rows(t.bookAuthors), (r) => str(r.bookId));
  const bookTags = group(rows(t.bookTags), (r) => str(r.bookId));
  const sessions = group(rows(t.readingSessions), (r) => str(r.bookId));
  const notes = group(rows(t.notes), (r) => str(r.bookId));
  const quotes = group(rows(t.quotes), (r) => str(r.bookId));

  const out: ReadBook[] = [];
  for (const b of rows(t.books)) {
    const id = str(b.id);
    const title = str(b.title);
    if (!id || !title || b.isDeleted === 1) continue;
    const finishes = (sessions.get(id) ?? [])
      .map((s) => ({ date: str(s.endDate) ?? "", volumes: num(s.volumes) }))
      .filter((f) => DATE.test(f.date))
      .sort((a, b2) => a.date.localeCompare(b2.date))
      .map((f) => (f.volumes && f.volumes > 1 ? f : { date: f.date }));
    if (finishes.length === 0 && b.status !== "finished") continue; // 読み終えたものだけ
    const noteText = (notes.get(id) ?? [])
      .filter((n) => str(n.body))
      .sort((a, b2) => (num(b2.createdAt) ?? 0) - (num(a.createdAt) ?? 0))
      .map((n) => (num(n.volume) ? `${n.volume}巻：${str(n.body)}` : str(n.body)!))
      .join(" / ")
      .slice(0, 400);
    const score = num(b.totalScore);
    out.push({
      id,
      title,
      kind: b.kind === "comic" ? "comic" : "book",
      authors: (bookAuthors.get(id) ?? [])
        .filter((r) => (str(r.role) ?? "author") === "author")
        .sort((a, b2) => (num(a.order) ?? 0) - (num(b2.order) ?? 0))
        .map((r) => authors.get(str(r.authorId)))
        .filter((n): n is string => !!n)
        .slice(0, 3),
      format: FORMAT[str(b.format) ?? ""],
      series: series.get(str(b.seriesId)),
      finishes,
      score: score !== undefined && score > 0 ? Math.round(score) : undefined,
      tags: (bookTags.get(id) ?? []).map((r) => tags.get(str(r.tagId))).filter((n): n is string => !!n),
      note: noteText || undefined,
      quotes: (quotes.get(id) ?? [])
        .map((q) => str(q.body))
        .filter((q): q is string => !!q)
        .slice(0, 3)
        .map((q) => q.slice(0, 120)),
    });
  }
  return out;
};

/** 日付ごとに、その日に読み終えたもの（「『題名』」を「、」でつないだ文字） */
export const finishedByDate = (books: ReadBook[]): Record<string, string> => {
  const map: Record<string, string[]> = {};
  for (const b of books) for (const f of b.finishes) (map[f.date] ??= []).push(`『${b.title}』${f.volumes ? `${f.volumes}巻` : ""}`);
  return Object.fromEntries(Object.entries(map).map(([d, list]) => [d, list.join("、")]));
};

/** 評価の高い順（評価なしは最後、同じなら最近読んだ順） */
export const topRated = (books: ReadBook[], kind: ReadBook["kind"], limit = 10): ReadBook[] =>
  books
    .filter((b) => b.kind === kind)
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || (b.finishes.at(-1)?.date ?? "").localeCompare(a.finishes.at(-1)?.date ?? ""))
    .slice(0, limit);

/** AIに渡す読書の要約（日記の下書き・まとめ用） */
export const readingHint = (books: ReadBook[]): string => {
  if (books.length === 0) return "";
  const authorCount = new Map<string, number>();
  for (const b of books) for (const a of b.authors) authorCount.set(a, (authorCount.get(a) ?? 0) + 1);
  const topAuthors = [...authorCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a, n]) => `${a}（${n}）`);
  const fmt = (list: ReadBook[]): string => list.map((b) => `${b.title}${b.score ? `（${b.score}点）` : ""}`).join("、");
  const tops = topRated(books, "book", 8).filter((b) => b.score);
  const comics = topRated(books, "comic", 5).filter((b) => b.score);
  return [
    `読書記録：本・漫画 ${books.length}作品`,
    topAuthors.length ? `よく読む著者：${topAuthors.join("、")}` : "",
    tops.length ? `評価の高い本：${fmt(tops)}` : "",
    comics.length ? `評価の高い漫画：${fmt(comics)}` : "",
  ]
    .filter(Boolean)
    .join("\n");
};

/** ReadBook を保存できる形に（undefined を入れない） */
export const normalizeReadBook = (raw: unknown): ReadBook | null => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Row;
  const id = str(r.id);
  const title = str(r.title);
  if (!id || !title) return null;
  return {
    id,
    title,
    kind: r.kind === "comic" ? "comic" : "book",
    authors: Array.isArray(r.authors) ? r.authors.filter((a): a is string => typeof a === "string") : [],
    format: str(r.format),
    series: str(r.series),
    finishes: rows(r.finishes)
      .map((f) => ({ date: str(f.date) ?? "", volumes: num(f.volumes) }))
      .filter((f) => DATE.test(f.date))
      .map((f) => (f.volumes ? f : { date: f.date })),
    score: num(r.score),
    tags: Array.isArray(r.tags) ? r.tags.filter((a): a is string => typeof a === "string") : [],
    note: str(r.note),
    quotes: Array.isArray(r.quotes) ? r.quotes.filter((a): a is string => typeof a === "string") : [],
  };
};
