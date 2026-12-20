// src/domain/selfBook.ts — じぶん＝自分の説明書（2026-12-20 作り直し）
//
// ねらい：パッと聞かれたときに「自分は何が好きか・音楽なら・考え方なら」を一言で言えるようにする。
// テーマごとに「一言で言うと」を持つ。自分で書いた一言（mine）と、AIが日記から読んだ一言（ai）の2本立て。
// AIの一言は下書き。自分の一言が無いテーマは、AIの下書きを薄く出す。2つの違い（ズレ）にAIがひとこと添える。
// 保存は設定の selfBook（本人の Firestore だけ）。今までの自己分析・好きなもののデータはそのまま残し、下に出すだけ。
import type { DiaryEntry } from "./models";
import type { Ask } from "./aiDiary";

export interface SelfTheme {
  id: string;
  label: string;
  icon: string;
  /** 自分で書いた一言 */
  mine?: string;
  /** AIが日記から読んだ一言 */
  ai?: string;
  /** AIがそう読んだ例（日記にあったものの名前など、短く） */
  aiExamples?: string[];
  /** 自分とAIのズレについてのAIのひとこと */
  gap?: string;
}

export interface SelfTrait {
  title: string;
  text: string;
  /** そう読んだ日記の日付 */
  dates: string[];
}

export interface SelfBook {
  themes: SelfTheme[];
  /** 一言で言うと自分は（自分で書いた） */
  mineSummary?: string;
  /** 一言で言うと（AI） */
  aiSummary?: string;
  /** AIが見た性格・考え方 */
  traits: SelfTrait[];
  /** ズレ全体へのAIのコメント */
  gapComment?: string;
  /** AIが最後に日記を読んだ日 */
  aiDate?: string;
  /** そのとき読んだ日記の件数・期間 */
  aiRange?: { count: number; from: string; to: string };
  gapDate?: string;
}

/** 最初から用意するテーマ。id は保存に入るので変えないこと（名前は直せる） */
export const DEFAULT_THEMES: Array<Pick<SelfTheme, "id" | "label" | "icon">> = [
  { id: "music", label: "音楽", icon: "🎵" },
  { id: "books", label: "本・漫画", icon: "📚" },
  { id: "screen", label: "映画・アニメ・お笑い", icon: "🎬" },
  { id: "food", label: "食べもの", icon: "🍜" },
  { id: "places", label: "好きな場所・過ごし方", icon: "🏞" },
  { id: "hobby", label: "夢中になること", icon: "🎯" },
  { id: "thinking", label: "考え方", icon: "💭" },
  { id: "values", label: "大事にしていること", icon: "🧭" },
  { id: "people", label: "人づきあい", icon: "🤝" },
  { id: "dislike", label: "苦手なこと", icon: "🌧" },
];

export const emptySelfBook = (): SelfBook => ({ themes: DEFAULT_THEMES.map((t) => ({ ...t })), traits: [] });

const s = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(s).filter((x): x is string => !!x) : []);

export const normalizeSelfBook = (raw: unknown): SelfBook => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const saved = Array.isArray(r.themes) ? (r.themes as Array<Record<string, unknown>>) : [];
  const themes: SelfTheme[] = [];
  for (const t of saved) {
    const id = s(t?.id);
    const label = s(t?.label);
    if (!id || !label || themes.some((x) => x.id === id)) continue;
    themes.push({ id, label, icon: s(t.icon) ?? "・", mine: s(t.mine), ai: s(t.ai), aiExamples: arr(t.aiExamples), gap: s(t.gap) });
  }
  if (themes.length === 0) themes.push(...DEFAULT_THEMES.map((t) => ({ ...t })));
  const traits: SelfTrait[] = (Array.isArray(r.traits) ? (r.traits as Array<Record<string, unknown>>) : [])
    .map((t) => ({ title: s(t?.title) ?? "", text: s(t?.text) ?? "", dates: arr(t?.dates) }))
    .filter((t) => t.title && t.text);
  const range = r.aiRange as Record<string, unknown> | undefined;
  return {
    themes,
    traits,
    mineSummary: s(r.mineSummary),
    aiSummary: s(r.aiSummary),
    gapComment: s(r.gapComment),
    aiDate: s(r.aiDate),
    gapDate: s(r.gapDate),
    aiRange: range && typeof range.count === "number" ? { count: range.count, from: s(range.from) ?? "", to: s(range.to) ?? "" } : undefined,
  };
};

/** 日記を読ませる分を選ぶ。新しい方を厚めに（半分）、残りは昔から満遍なく */
export const sampleDiary = (entries: DiaryEntry[], maxChars = 80000): DiaryEntry[] => {
  const list = entries.filter((e) => e.text.trim().length >= 10).sort((a, b) => b.date.localeCompare(a.date));
  const out: DiaryEntry[] = [];
  let used = 0;
  let i = 0;
  for (; i < list.length && used < maxChars / 2; i++) {
    out.push(list[i]);
    used += list[i].text.length;
  }
  const rest = list.slice(i);
  if (rest.length > 0 && used < maxChars) {
    const avg = rest.reduce((n, e) => n + e.text.length, 0) / rest.length;
    const want = Math.max(1, Math.floor((maxChars - used) / Math.max(avg, 1)));
    const step = Math.max(1, rest.length / want);
    for (let k = 0; k < rest.length && used < maxChars; k += step) {
      const e = rest[Math.floor(k)];
      out.push(e);
      used += e.text.length;
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
};

const line = (e: DiaryEntry): string => `[${e.date}] ${e.text.replace(/\s+/g, " ").trim()}`;

const CARE =
  "守ること：体調・病気・心の不調は推測で書かない。家族や友だちなど他人の私的なことは書かず、名前も出さない（「家族」「子ども」「友だち」と書く）。" +
  "ほめすぎず、日記にあることだけを根拠に、本人が読んで「たしかに」と思える言い方で。わからないテーマは空にする。";

const parse = <T>(text: string): T | null => {
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "")) as T;
  } catch {
    return null;
  }
};

/** AIが日記から自分を読む（1回呼ぶ） */
export const readSelf = async (ask: Ask, entries: DiaryEntry[], book: SelfBook, today: string, maxChars = 80000): Promise<SelfBook> => {
  const picked = sampleDiary(entries, maxChars);
  if (picked.length === 0) throw new Error("読める日記がまだない");
  const themeList = book.themes.map((t) => `- ${t.id}: ${t.label}`).join("\n");
  const prompt =
    `下は一人の人の日記（${picked.length}件の抜き出し）。この人を外から見て、テーマごとに「一言で言うと」をまとめて。\n` +
    `パッと「何が好き？」「どんな考え方？」と聞かれたときに答えに使える、具体的で短い言葉（40字くらいまで）にする。\n` +
    `examples には日記に出てくる具体的な名前（曲・本・店・場所など）を3つまで。\n` +
    `traits はこの人の性格・考え方・大事にしていることを4〜6個。title は10字くらい、text は2文まで、dates はそう読んだ日記の日付（2つまで）。\n` +
    `summary は「一言で言うと、こういう人」を1〜2文で。\n${CARE}\n\nテーマ：\n${themeList}\n\n` +
    `JSONだけで返す：{"summary":"","themes":[{"id":"","text":"","examples":[]}],"traits":[{"title":"","text":"","dates":[]}]}\n\n日記：\n` +
    picked.map(line).join("\n");
  const res = parse<{ summary?: unknown; themes?: Array<{ id?: unknown; text?: unknown; examples?: unknown }>; traits?: Array<{ title?: unknown; text?: unknown; dates?: unknown }> }>(
    await ask([{ text: prompt }], { json: true }),
  );
  if (!res) throw new Error("うまく読めなかった");
  const known = new Set(picked.map((e) => e.date));
  const byId = new Map((res.themes ?? []).map((t) => [s(t.id), t]));
  return {
    ...book,
    aiSummary: s(res.summary),
    themes: book.themes.map((t) => {
      const r = byId.get(t.id);
      return { ...t, ai: s(r?.text), aiExamples: arr(r?.examples).slice(0, 3), gap: undefined };
    }),
    traits: (res.traits ?? [])
      .map((t) => ({ title: s(t.title) ?? "", text: s(t.text) ?? "", dates: arr(t.dates).filter((d) => known.has(d)).slice(0, 2) }))
      .filter((t) => t.title && t.text)
      .slice(0, 6),
    gapComment: undefined,
    gapDate: undefined,
    aiDate: today,
    aiRange: { count: picked.length, from: picked[0].date, to: picked[picked.length - 1].date },
  };
};

/** 自分の一言とAIの一言のズレを見てもらう（日記は送らない。安い） */
export const compareSelf = async (ask: Ask, book: SelfBook, today: string): Promise<SelfBook> => {
  const pairs = book.themes.filter((t) => t.mine && t.ai);
  if (pairs.length === 0 && !(book.mineSummary && book.aiSummary)) throw new Error("自分の一言とAIの一言がそろっているテーマがまだない");
  const prompt =
    `一人の人について、本人が書いた「自分はこう」と、AIが本人の日記から読んだ「こう見える」を並べる。\n` +
    `テーマごとに、ズレているところ・本人が気づいていなさそうなところを1文で（ほぼ同じなら「ほぼ同じ」と短く）。\n` +
    `最後に全体のコメントを2〜3文で。責めず、おもしろがる調子で。${CARE}\n\n` +
    (book.mineSummary && book.aiSummary ? `一言で言うと：本人「${book.mineSummary}」／AI「${book.aiSummary}」\n` : "") +
    pairs.map((t) => `- ${t.id}（${t.label}）：本人「${t.mine}」／AI「${t.ai}」`).join("\n") +
    `\n\nJSONだけで返す：{"themes":[{"id":"","gap":""}],"comment":""}`;
  const res = parse<{ themes?: Array<{ id?: unknown; gap?: unknown }>; comment?: unknown }>(await ask([{ text: prompt }], { json: true }));
  if (!res) throw new Error("うまく比べられなかった");
  const byId = new Map((res.themes ?? []).map((t) => [s(t.id), s(t.gap)]));
  return {
    ...book,
    themes: book.themes.map((t) => (t.mine && t.ai ? { ...t, gap: byId.get(t.id) } : { ...t, gap: undefined })),
    gapComment: s(res.comment),
    gapDate: today,
  };
};

/** テーマに出す一言（自分のがあれば自分の、無ければAIの下書き） */
export const themeText = (t: SelfTheme): { text?: string; draft: boolean } => (t.mine ? { text: t.mine, draft: false } : { text: t.ai, draft: Boolean(t.ai) });
