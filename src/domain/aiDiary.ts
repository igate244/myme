// src/domain/aiDiary.ts — 日記と Gemini の受け渡し（2026-12-20）。Gemini を呼ぶ部分は渡された関数に任せる（テストしやすいように）
import type { DiaryEntry, TodoItem } from "./models";

export type Ask = (parts: Array<{ text: string } | { inline_data: { mime_type: string; data: string } }>, opts?: { system?: string; json?: boolean }) => Promise<string>;

const parse = <T>(text: string): T | null => {
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "")) as T;
  } catch {
    return null;
  }
};

/* ------------------------------------------------------------------ 声で日記 */
export const VOICE_SYSTEM =
  "あなたは日記の清書係です。音声を聞き取り、話した本人が書いた日記の文章にしてください。" +
  "「えー」「あの」などの言いよどみや言い直しは取り、聞き取りや変換の誤りは直します。" +
  "話した内容は足さず、減らしすぎず、口調（話し言葉・方言）はそのまま残します。" +
  "要約や見出し、前置きは書かず、日記の本文だけを出してください。";

export const voiceToDiary = async (ask: Ask, audioBase64: string, mime: string): Promise<string> =>
  (await ask([{ text: "この音声を日記の文章にしてください。" }, { inline_data: { mime_type: mime, data: audioBase64 } }], { system: VOICE_SYSTEM })).trim();

/* ------------------------------------------------------------------ 日記に聞く */
const line = (e: DiaryEntry): string =>
  `[${e.date}] ${e.text.replace(/\s+/g, " ").trim()}${e.tags.length ? ` #${e.tags.join(" #")}` : ""}${e.place ? ` (${e.place})` : ""}`;

/** 質問から探す言葉で日記を絞る（多いものから、全部で maxChars まで） */
export const pickEntries = (entries: DiaryEntry[], keywords: string[], opts: { from?: string; to?: string; maxChars?: number } = {}): DiaryEntry[] => {
  const words = [...new Set(keywords.map((k) => k.trim()).filter((k) => k.length > 0))];
  const scored: Array<{ e: DiaryEntry; score: number }> = [];
  for (const e of entries) {
    if (opts.from && e.date < opts.from) continue;
    if (opts.to && e.date > opts.to) continue;
    const hay = `${e.text} ${e.tags.join(" ")} ${e.place ?? ""}`;
    const score = words.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0);
    if (score > 0) scored.push({ e, score });
  }
  scored.sort((a, b) => b.score - a.score || b.e.date.localeCompare(a.e.date));
  const out: DiaryEntry[] = [];
  let total = 0;
  const max = opts.maxChars ?? 60000;
  for (const { e } of scored) {
    const len = line(e).length;
    if (total + len > max) break;
    out.push(e);
    total += len;
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
};

export interface AskResult {
  answer: string;
  dates: string[];
  searched: number;
}

export const askDiary = async (ask: Ask, question: string, entries: DiaryEntry[], today: string): Promise<AskResult> => {
  // 1. 探す言葉を出してもらう（日記の本文は送らない）
  const kw = parse<{ keywords?: unknown; from?: unknown; to?: unknown }>(
    await ask(
      [
        {
          text:
            `今日は${today}。次の質問の答えを、日本語の日記から文字の一致で探します。日記に出てきそうな言葉を10〜25個、JSONで出してください。` +
            "名前はひらがな・カタカナ・漢字、ちゃん付けや呼び名、略し方も入れてください。期間がはっきりしていれば from / to（YYYY-MM-DD）も。" +
            `形式：{"keywords":["…"],"from":null,"to":null}\n質問：${question}`,
        },
      ],
      { json: true },
    ),
  );
  const keywords = Array.isArray(kw?.keywords) ? kw.keywords.filter((k): k is string => typeof k === "string") : question.split(/\s+/);
  const from = typeof kw?.from === "string" ? kw.from : undefined;
  const to = typeof kw?.to === "string" ? kw.to : undefined;
  const picked = pickEntries(entries, keywords, { from, to });
  if (picked.length === 0) return { answer: "それらしい日記が見つからなかった。言い方を変えて聞いてみて。", dates: [], searched: 0 };

  // 2. 絞った日記だけを渡して答えてもらう
  const res = parse<{ answer?: unknown; dates?: unknown }>(
    await ask(
      [{ text: `日記（${picked.length}件）：\n${picked.map(line).join("\n")}\n\n質問：${question}` }],
      {
        system:
          `あなたは日記を書いた本人のために、本人の日記を読んで質問に答えます。今日は${today}。` +
          "日記に書いてあることだけを根拠に、短く、話し言葉で答えてください。わからなければ「日記には見つからなかった」と答えます。" +
          '根拠にした日記の日付を dates に入れます。形式：{"answer":"…","dates":["YYYY-MM-DD"]}',
        json: true,
      },
    ),
  );
  const answer = typeof res?.answer === "string" && res.answer.trim() ? res.answer.trim() : "うまく答えられなかった。もう一度聞いてみて。";
  const known = new Set(entries.map((e) => e.date));
  const dates = Array.isArray(res?.dates) ? [...new Set(res.dates.filter((d): d is string => typeof d === "string" && known.has(d)))].sort() : [];
  return { answer, dates, searched: picked.length };
};

/* ------------------------------------------------------------ 日記から「やること」候補 */
export interface TodoCandidate {
  title: string;
  due?: string;
}

export const todoCandidates = async (ask: Ask, entry: DiaryEntry, today: string, existing: TodoItem[]): Promise<TodoCandidate[]> => {
  if (!entry.text.trim()) return [];
  const res = parse<{ todos?: unknown }>(
    await ask(
      [{ text: `日記の日付：${entry.date}（今日は${today}）\n日記：\n${entry.text}` }],
      {
        system:
          "日記の中から、書いた本人がこれからやらなければいけないこと（買う・払う・連絡する・予約する・持っていく など）だけを抜き出します。" +
          "もう済んだこと、ほかの人がやること、ただの感想は入れません。無ければ空にします。" +
          "title は「おむつを買う」のように短く。期限が日記からわかれば due に YYYY-MM-DD、わからなければ null。最大5件。" +
          '形式：{"todos":[{"title":"…","due":null}]}',
        json: true,
      },
    ),
  );
  const open = new Set(existing.filter((t) => !t.doneAt).map((t) => t.title.trim()));
  const list = Array.isArray(res?.todos) ? res.todos : [];
  const out: TodoCandidate[] = [];
  for (const t of list) {
    const o = t as { title?: unknown; due?: unknown };
    if (typeof o.title !== "string" || !o.title.trim() || open.has(o.title.trim())) continue;
    const c: TodoCandidate = { title: o.title.trim().slice(0, 60) };
    if (typeof o.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.due) && o.due >= today) c.due = o.due;
    out.push(c);
  }
  return out.slice(0, 5);
};
