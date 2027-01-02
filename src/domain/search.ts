// src/domain/search.ts — 全部まとめて検索（日記・年表・VISION・知る・遺す・ToDo）。2026-12-25、本人の選択
//
// 記録を「探せる1件」にそろえて（buildDocs）、言葉で絞る（findDocs）。日記だけは件数が多く、タグや人でも絞るので diary.ts の searchDiary で探す。
// 言葉はスペース区切りで、全部ふくむもの（AND）か、どれかをふくむもの（OR）。大文字と小文字、全角と半角の英数字、ひらがなとカタカナは区別しない（fold）。
import type { BucketItem, FavoriteItem, GrowthLog, LegacyItem, LifeLog, StrategyItem, TodoItem, UserProfile } from "./models";
import type { DailyInputs } from "./dailyInput";
import type { ReadBook } from "./readingLog";
import { kidsOf, kindsLabel, kindsOf, nendoOf, type Work } from "./growth";
import { NO_LIKES, allKinds, likeRows, type LikesBook } from "./likes";
import { QUESTIONS, type SelfQA } from "./selfQA";

export type SearchKind = "diary" | "timeline" | "vision" | "core" | "letter" | "todo";
export const SEARCH_KINDS: Array<{ id: SearchKind; label: string }> = [
  { id: "todo", label: "ToDo" },
  { id: "diary", label: "日記" },
  { id: "timeline", label: "年表" },
  { id: "vision", label: "VISION" },
  { id: "core", label: "知る" },
  { id: "letter", label: "遺す" },
];

/** 押したら開くもの */
export type HitTarget =
  | { type: "todo" | "life" | "growth" | "work" | "bucket" | "question" | "liked" | "dislike" | "truth" | "quote" | "letter" | "profile"; id: string }
  | { type: "values" | "summary"; id: "" }
  /** 日記のその日 */
  | { type: "day"; id: string };

export interface SearchDoc {
  key: string;
  kind: SearchKind;
  /** 何の記録か（「やりたいこと」「真理」など） */
  label: string;
  date?: string;
  title: string;
  body?: string;
  /** 画面には出さないが、探すときは見る言葉（子どもの名前など） */
  extra?: string;
  /** 済んだもの（薄く出す） */
  done?: boolean;
  target: HitTarget;
}

/** 比べるための形。1文字を1文字に直すだけなので、見つけた場所はそのまま元の文の場所になる */
export const fold = (text: string): string =>
  text
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[A-Z]/g, (c) => c.toLowerCase());

export const wordsOf = (query: string): string[] => [...new Set(fold(query).split(/\s+/).filter(Boolean))];

export const hasAll = (text: string, words: string[]): boolean => {
  const t = fold(text);
  return words.every((w) => t.includes(w));
};

/** 言葉の組み合わせ方：all＝全部ふくむ（AND）、any＝どれかふくむ（OR）。2026-12-26 本人の希望 */
export type WordMode = "all" | "any";

export const hasWords = (text: string, words: string[], mode: WordMode): boolean => {
  if (mode === "all" || words.length === 0) return hasAll(text, words);
  const t = fold(text);
  return words.some((w) => t.includes(w));
};

/** 文を、当たった所とそれ以外に分ける（色をつける用） */
export const splitHits = (text: string, words: string[]): Array<{ text: string; hit: boolean }> => {
  if (words.length === 0 || !text) return [{ text, hit: false }];
  const t = fold(text);
  const on = new Array<boolean>(text.length).fill(false);
  for (const w of words) for (let i = t.indexOf(w); i !== -1; i = t.indexOf(w, i + w.length)) on.fill(true, i, i + w.length);
  const out: Array<{ text: string; hit: boolean }> = [];
  for (let i = 0, start = 0; i < text.length; i++) {
    if (i + 1 === text.length || on[i + 1] !== on[i]) {
      out.push({ text: text.slice(start, i + 1), hit: on[i] });
      start = i + 1;
    }
  }
  return out;
};

/** 長い文から、最初に当たった所のまわりだけ取り出す */
export const snippet = (text: string, words: string[], before = 24, length = 110): string => {
  if (text.length <= length) return text;
  const t = fold(text);
  const at = Math.min(...words.map((w) => t.indexOf(w)).filter((i) => i >= 0), text.length);
  const start = at === text.length ? 0 : Math.max(0, at - before);
  return `${start > 0 ? "…" : ""}${text.slice(start, start + length).trim()}${start + length < text.length ? "…" : ""}`;
};

export interface SearchSource {
  todos: TodoItem[];
  life: LifeLog[];
  growth: GrowthLog[];
  works: Work[];
  /** 家族（自分は id "self"） */
  people: Array<{ id: string; name: string }>;
  buckets: BucketItem[];
  letters: LegacyItem[];
  qa: SelfQA;
  /** 好きの種類と時期（無ければ、最初からある種類だけ） */
  likes?: LikesBook;
  favorites: FavoriteItem[];
  strategies: StrategyItem[];
  profile: UserProfile | null;
  inputs: DailyInputs;
  books: ReadBook[];
}

const PROFILE_FIELDS: Array<{ key: keyof UserProfile; tab: string; label: string }> = [
  { key: "location", tab: "basic", label: "居住地" },
  { key: "surface", tab: "basic", label: "表層（建前）" },
  { key: "deep", tab: "basic", label: "深層（本音）" },
  { key: "bodyRhythm", tab: "os", label: "リズム" },
  { key: "bodyCare", tab: "os", label: "メンテナンス" },
  { key: "mindDecision", tab: "os", label: "判断ロジック" },
  { key: "mindLearning", tab: "os", label: "学習スタイル" },
  { key: "socialStyle", tab: "os", label: "対人・交流" },
  { key: "fuel", tab: "driver", label: "燃料（喜び）" },
  { key: "rules", tab: "driver", label: "矜持（怒り）" },
  { key: "envy", tab: "driver", label: "渇望（嫉妬）" },
  { key: "strengths", tab: "skill", label: "強み" },
  { key: "weaknesses", tab: "skill", label: "弱み" },
];

const join = (...parts: Array<string | undefined>): string | undefined => parts.filter((p) => p?.trim()).join("\n") || undefined;

/** 日記の本文以外の、探せるもの全部。種類ごとに見やすい順（ToDoはまだのものから、日付のあるものは新しい順） */
export const buildDocs = (s: SearchSource): SearchDoc[] => {
  const nameOf = (id: string): string => (id === "self" ? "" : (s.people.find((p) => p.id === id)?.name ?? ""));
  const names = (ids?: string[]): string => (ids ?? []).map(nameOf).filter(Boolean).join("・");
  const docs: SearchDoc[] = [];

  const todos = [...s.todos].sort((a, b) => Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)) || (b.doneAt ?? "").localeCompare(a.doneAt ?? "") || (a.due ?? "9").localeCompare(b.due ?? "9"));
  for (const t of todos) docs.push({ key: `todo-${t.id}`, kind: "todo", label: t.doneAt ? "済んだこと" : "ToDo", date: t.doneAt ?? t.due, title: t.title, done: Boolean(t.doneAt), target: { type: "todo", id: t.id } });

  const line: SearchDoc[] = [
    ...s.life.map((l): SearchDoc => ({ key: `life-${l.id}`, kind: "timeline", label: names(l.people) || "出来事", date: l.date, title: l.title, body: l.detail, extra: names(l.people), target: { type: "life", id: l.id } })),
    ...s.growth.map((g): SearchDoc => ({ key: `growth-${g.id}`, kind: "timeline", label: names(kidsOf(g)) || "子どもの成長", date: g.date, title: g.content, extra: `${names(kidsOf(g))}${g.nendo === undefined ? "" : ` ${g.nendo}年度`}`, target: { type: "growth", id: g.id } })),
    // 作品は、言葉（ひとこと・だれの・種類）で探せる。ひとことが無いものは種類の名前で出す
    ...s.works.map((w): SearchDoc => ({ key: `work-${w.id}`, kind: "timeline", label: `${names(kidsOf(w)) || "子ども"}の${kindsLabel(kindsOf(w)) || "写真"}`, date: w.date, title: w.note ?? `${kindsLabel(kindsOf(w)) || "写真"}${w.date || w.nendo === undefined ? "" : `（${w.nendo}年度）`}`, extra: `${names(kidsOf(w))} 作品 ${nendoOf(w.date) ?? w.nendo ?? ""}年度`, target: { type: "work", id: w.id } })),
  ];
  docs.push(...line.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")));

  for (const [date, text] of Object.entries(s.inputs).sort(([a], [b]) => b.localeCompare(a))) docs.push({ key: `input-${date}`, kind: "diary", label: "インプット", date, title: text, target: { type: "day", id: date } });
  for (const b of s.books) {
    const last = b.finishes.map((f) => f.date).sort().at(-1);
    if (!last) continue;
    docs.push({ key: `book-${b.id}`, kind: "diary", label: "読み終えた本", date: last, title: b.title, body: join(b.authors.join("・"), b.note, ...b.quotes), extra: join(b.series, b.tags.join(" ")), target: { type: "day", id: last } });
  }

  for (const b of [...s.buckets].sort((x, y) => Number(x.status === "done") - Number(y.status === "done"))) {
    docs.push({
      key: `bucket-${b.id}`,
      kind: "vision",
      label: b.status === "done" ? "できたこと" : b.status === "doing" ? "やっている" : "やりたいこと",
      date: b.status === "done" ? b.doneDate : b.deadline,
      title: b.title,
      body: join(b.detail, b.checklist.map((c) => c.label).join("・")),
      extra: names(b.people),
      done: b.status === "done",
      target: { type: "bucket", id: b.id },
    });
  }

  if (s.qa.summary) docs.push({ key: "summary", kind: "core", label: "ひと言でいうと", title: s.qa.summary, target: { type: "summary", id: "" } });
  if (s.qa.values.length) docs.push({ key: "values", kind: "core", label: "価値観", title: s.qa.values.join("・"), target: { type: "values", id: "" } });
  for (const q of QUESTIONS) {
    const a = s.qa.answers[q.id];
    const text = a?.mine || a?.ai;
    if (text) docs.push({ key: `q-${q.id}`, kind: "core", label: a?.mine ? "質問の答え" : "AIの下書き", title: q.text, body: text, target: { type: "question", id: q.id } });
  }
  const likes = s.likes ?? NO_LIKES;
  for (const r of likeRows(s.qa.collection, s.favorites, likes)) {
    const kind = allKinds(likes).find((k) => k.id === r.kind)?.label ?? "もの";
    docs.push({
      key: `liked-${r.key}`,
      kind: "core",
      label: `${r.until ? "前に" : ""}好き${r.until ? "だった" : "な"}${kind}`,
      date: r.since?.length === 10 ? r.since : undefined,
      title: r.title,
      body: join(r.note, r.fav?.reason, r.points.join("・"), r.fav?.since, r.fav?.memo),
      extra: `好きなもの 好きな${kind}`,
      done: Boolean(r.until),
      target: { type: "liked", id: r.key },
    });
  }
  for (const f of s.favorites) {
    if (f.feeling === "dislike") docs.push({ key: `dislike-${f.id}`, kind: "core", label: "苦手なもの", title: f.title, body: join(f.reason, f.points.join("・"), f.since, f.memo), target: { type: "dislike", id: f.id } });
  }
  for (const t of s.strategies) {
    const quote = t.kind === "quote";
    docs.push({
      key: `strategy-${t.id}`,
      kind: "core",
      label: quote ? "刺さった言葉" : "真理",
      title: t.kind === "definition" ? `${t.title}とは` : t.title,
      body: join(t.detail, t.source, ...t.notes.map((n) => n.text)),
      target: { type: quote ? "quote" : "truth", id: t.id },
    });
  }
  for (const l of s.letters) {
    if (l.category === "message") docs.push({ key: `letter-${l.id}`, kind: "letter", label: `${l.forWho ?? names(l.forPeople)}への手紙`, date: l.date, title: l.title, body: l.content, extra: join(l.forWho, names(l.forPeople)), target: { type: "letter", id: l.id } });
  }
  for (const f of PROFILE_FIELDS) {
    const text = s.profile?.[f.key];
    if (text?.trim()) docs.push({ key: `profile-${f.key}`, kind: "core", label: "自己分析", title: f.label, body: text, target: { type: "profile", id: f.tab } });
  }
  return docs;
};

export const findDocs = (docs: SearchDoc[], words: string[], mode: WordMode = "all"): SearchDoc[] =>
  words.length === 0 ? [] : docs.filter((d) => hasWords([d.title, d.body, d.extra].filter(Boolean).join("\n"), words, mode));
