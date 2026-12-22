// src/domain/aiDiary.ts — 日記と Gemini の受け渡し（2026-12-20）。Gemini を呼ぶ部分は渡された関数に任せる（テストしやすいように）
import type { DiaryEntry, TodoItem, TodoRepeat } from "./models";
import { sampleDiary } from "./selfBook";

export type Ask = (
  parts: Array<{ text: string } | { inline_data: { mime_type: string; data: string } }>,
  opts?: { system?: string; json?: boolean; model?: "lite" | "pro"; liteOnly?: boolean },
) => Promise<string>;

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
  "話した内容は足さず、減らしすぎません。書き方は、下に本人の書き方の説明があればそれに合わせ、無ければ話した口調（話し言葉・方言）のままにします。" +
  "要約や見出し、前置きは書かず、日記の本文だけを出してください。";

/** 単語帳を指示に足す（「花子（はなこ）」のように読みを、「：」の後ろに意味を添えてもいい） */
export const wordsHint = (words: string[]): string => {
  const list = [...new Set(words.map((w) => w.trim()).filter(Boolean))];
  if (list.length === 0) return "";
  const withMeaning = list.some((w) => parseWord(w).meaning);
  return (
    `\n次の言葉は日記によく出る名前や言葉です（括弧の中は読み。読みがないものは名前として自然な読みを考える` +
    (withMeaning ? "。「：」の後ろはその言葉の意味（誰・何か）で、聞き分けや文脈の手がかりにする。意味の文は日記に書き足さない" : "") +
    "）。ひらがなで聞こえても、ちゃん・くん・さんが付いていても、音が合えば必ずこの書き方（漢字）にしてください。" +
    (withMeaning ? `\n${list.map((w) => `・${w}`).join("\n")}` : `\n${list.join("、")}`)
  );
};

export const voiceToDiary = async (ask: Ask, audioBase64: string, mime: string, words: string[] = [], style: DiaryStyle | null = null): Promise<string> =>
  (
    await ask([{ text: "この音声を日記の文章にしてください。" }, { inline_data: { mime_type: mime, data: audioBase64 } }], {
      system: VOICE_SYSTEM + wordsHint(words) + styleHint(style),
    })
  ).trim();

/* ------------------------------------------------------------ 声で日記＋ToDo の振り分け（2026-12-21） */
export interface VoiceTodo {
  title: string;
  due?: string;
  repeat?: TodoRepeat;
}

const WEEK_JA = "日月火水木金土";
const VOICE_SPLIT =
  "\n\nまた、話の中に「ToDoに入れて」「やることに追加」「〇〇やらなきゃ、ToDoに」のように、ToDo（やること）に入れるよう頼む部分があれば、" +
  "それは日記には入れず todos に分けてください。頼まれていないこと（ただの予定の話・やったことの話）は todos に入れません。" +
  "title は短く（例：おむつを買う）。期限の言い方（今日・明日・あさって・〇曜・来週・〇日・月末）があれば、下の今日の日付をもとに YYYY-MM-DD にして due に。" +
  "「毎週〇曜」「毎月〇日」「毎年〇月〇日」のくり返しがあれば repeat に {\"kind\":\"week\",\"days\":[0〜6（日=0）]} / {\"kind\":\"month\",\"day\":1〜31} / {\"kind\":\"year\",\"md\":\"MM-DD\"}。" +
  "「ToDoに入れて」などの指示の言葉は日記の文から取ります。日記にする部分が無ければ diary は空。" +
  '\n形式：{"diary":"…","todos":[{"title":"…","due":"YYYY-MM-DD","repeat":null}]}';

const okRepeat = (r: unknown): TodoRepeat | undefined => {
  if (!r || typeof r !== "object") return undefined;
  const o = r as Record<string, unknown>;
  if (o.kind === "week" && Array.isArray(o.days)) {
    const days = [...new Set(o.days.filter((d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6))].sort();
    return days.length ? { kind: "week", days } : undefined;
  }
  if (o.kind === "month" && Number.isInteger(o.day) && (o.day as number) >= 1 && (o.day as number) <= 31) return { kind: "month", day: o.day as number };
  if (o.kind === "year" && typeof o.md === "string" && /^\d{2}-\d{2}$/.test(o.md)) return { kind: "year", md: o.md };
  return undefined;
};

/** Gemini の答え（JSON）を日記の文と ToDo に分ける。JSON でなければ全部日記 */
export const parseVoiceSplit = (raw: string): { diary: string; todos: VoiceTodo[] } => {
  const j = parse<{ diary?: unknown; todos?: unknown }>(raw.trim());
  if (!j || typeof j !== "object") return { diary: raw.trim(), todos: [] };
  const todos: VoiceTodo[] = [];
  for (const x of Array.isArray(j.todos) ? j.todos : []) {
    const o = x as Record<string, unknown>;
    const title = typeof o?.title === "string" ? o.title.trim().slice(0, 80) : "";
    if (!title) continue;
    const t: VoiceTodo = { title };
    if (typeof o.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.due)) t.due = o.due;
    const r = okRepeat(o.repeat);
    if (r) t.repeat = r;
    todos.push(t);
  }
  return { diary: typeof j.diary === "string" ? j.diary.trim() : "", todos };
};

/** 声を日記の文にしつつ、「ToDoに入れて」の部分は ToDo に分ける（1回の呼び出しで） */
export const voiceToDiaryAndTodos = async (
  ask: Ask,
  audioBase64: string,
  mime: string,
  today: string,
  words: string[] = [],
  style: DiaryStyle | null = null,
): Promise<{ diary: string; todos: VoiceTodo[] }> => {
  const wd = WEEK_JA[new Date(`${today}T00:00:00`).getDay()];
  const raw = await ask([{ text: `今日は ${today}（${wd}）です。この音声を日記の文章にしてください。` }, { inline_data: { mime_type: mime, data: audioBase64 } }], {
    system: VOICE_SYSTEM + wordsHint(words) + styleHint(style) + VOICE_SPLIT,
    json: true,
  });
  return parseVoiceSplit(raw);
};

/** 日記によく出る「〇〇ちゃん」「〇〇くん」「〇〇さん」（漢字の名前）を多い順に。単語帳の候補 */
export const nameCandidates = (entries: DiaryEntry[], limit = 20): Array<{ word: string; count: number }> => {
  const m = new Map<string, number>();
  const re = /([一-龥々]{1,4})(ちゃん|くん|君|さん)/g;
  for (const e of entries) {
    for (const hit of e.text.matchAll(re)) {
      const w = hit[1] + hit[2];
      m.set(w, (m.get(w) ?? 0) + 1);
    }
  }
  return [...m.entries()]
    .filter(([, c]) => c >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word, count]) => ({ word, count }));
};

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

export const askDiary = async (ask: Ask, question: string, entries: DiaryEntry[], today: string, words: string[] = [], context = ""): Promise<AskResult> => {
  // 1. 探す言葉を出してもらう（日記の本文は送らない）
  const kw = parse<{ keywords?: unknown; from?: unknown; to?: unknown }>(
    await ask(
      [
        {
          text:
            `今日は${today}。次の質問の答えを、日本語の日記から文字の一致で探します。日記に出てきそうな言葉を10〜25個、JSONで出してください。` +
            "名前はひらがな・カタカナ・漢字、ちゃん付けや呼び名、略し方も入れてください。期間がはっきりしていれば from / to（YYYY-MM-DD）も。" +
            `形式：{"keywords":["…"],"from":null,"to":null}${wordsHint(words)}\n質問：${question}`,
        },
      ],
      { json: true },
    ),
  );
  const keywords = Array.isArray(kw?.keywords) ? kw.keywords.filter((k): k is string => typeof k === "string") : question.split(/\s+/);
  const from = typeof kw?.from === "string" ? kw.from : undefined;
  const to = typeof kw?.to === "string" ? kw.to : undefined;
  let picked = pickEntries(entries, keywords, { from, to });
  // 言葉で少ししか見つからなかったら、満遍なく抜いた日記で足す（28件で諦めていた：2026-12-20 夜）
  const used = picked.reduce((n, e) => n + e.text.length, 0);
  if (used < 30000) {
    const have = new Set(picked.map((e) => e.id));
    picked = [...picked, ...sampleDiary(entries.filter((e) => !have.has(e.id) && (!from || e.date >= from) && (!to || e.date <= to)), 40000 - used)].sort((a, b) =>
      a.date.localeCompare(b.date),
    );
  }
  if (picked.length === 0 && !context) return { answer: "それらしい日記が見つからなかった。言い方を変えて聞いてみて。", dates: [], searched: 0 };

  // 2. 絞った日記だけを渡して答えてもらう
  const res = parse<{ answer?: unknown; dates?: unknown }>(
    await ask(
      [{ text: `${context ? `参考（本人の記録：CORE（自分の説明書）・好きなもの・読書記録など）：\n${context}\n\n` : ""}日記（${picked.length}件）：\n${picked.map(line).join("\n")}\n\n質問：${question}` }],
      {
        system:
          `あなたは日記を書いた本人のために、本人の日記を読んで質問に答えます。今日は${today}。` +
          "日記と参考の記録に書いてあることだけを根拠に、短く、話し言葉で答えてください。好きなものや読んだ本など、日記になくても参考の記録にあればそこから答えます。どちらにもなければ「記録には見つからなかった」と答えます。" +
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

/* ------------------------------------------------------------ 単語帳を過去の日記から作る */
export interface WordEntry {
  word: string;
  reading?: string;
  /** 意味・ひと言の説明（「妻の名前」など。2026-12-21〜） */
  meaning?: string;
}

/** 「花子（はなこ）：妹の名前」の形にする／読む（読み・意味はなくてもいい） */
export const formatWord = (w: WordEntry): string => {
  const base = w.reading && w.reading !== w.word ? `${w.word}（${w.reading}）` : w.word;
  const m = w.meaning?.replace(/[\r\n]+/g, " ").trim();
  return m ? `${base}：${m}` : base;
};
export const parseWord = (s: string): { word: string; reading: string; meaning: string } => {
  const i = s.indexOf("：");
  const head = (i >= 0 ? s.slice(0, i) : s).trim();
  const meaning = i >= 0 ? s.slice(i + 1).trim() : "";
  const reading = head.match(/（(.*?)）$/)?.[1] ?? "";
  return { word: head.replace(/（.*?）$/, "").trim(), reading, meaning };
};
export const wordOf = (s: string): string => parseWord(s).word;

/** 日記を分けて Gemini に読ませ、聞き間違えやすい名前（人・呼び名・地名・店・施設）を読みつきで集める。日記に2回以上出るものだけ、多い順に */
export const buildWordBook = async (
  ask: Ask,
  entries: DiaryEntry[],
  onProgress?: (done: number, total: number) => void,
  chunkChars = 60000,
): Promise<string[]> => {
  const lines = [...entries].sort((a, b) => a.date.localeCompare(b.date)).map((e) => e.text.replace(/\s+/g, " ").trim()).filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  for (const l of lines) {
    if (cur.length + l.length > chunkChars && cur) {
      chunks.push(cur);
      cur = "";
    }
    cur += `${l}\n`;
  }
  if (cur) chunks.push(cur);

  const found = new Map<string, string | undefined>();
  for (let i = 0; i < chunks.length; i++) {
    onProgress?.(i, chunks.length);
    const res = parse<{ words?: unknown }>(
      await ask([{ text: chunks[i] }], {
        system:
          "これは一人の人の日記です。音声入力で聞き間違えやすい固有名詞を抜き出してください。" +
          "人の名前と呼び名（〇〇ちゃん・〇〇くんも別に）、地名、店や施設の名前、珍しい読みの言葉が対象です。ふつうの言葉は入れません。" +
          "reading はひらがなの読み（日記から読みがわからなければ一般的な読み）。最大80件。" +
          '形式：{"words":[{"word":"…","reading":"…"}]}',
        json: true,
      }),
    );
    for (const w of Array.isArray(res?.words) ? res.words : []) {
      const o = w as { word?: unknown; reading?: unknown };
      if (typeof o.word !== "string") continue;
      const word = o.word.trim();
      if (word.length < 1 || word.length > 20) continue;
      if (!found.has(word)) found.set(word, typeof o.reading === "string" && o.reading.trim() ? o.reading.trim() : undefined);
    }
  }
  onProgress?.(chunks.length, chunks.length);

  // 日記に何回出るかを数えて、2回以上のものを多い順に
  const all = lines.join("\n");
  const counted = [...found.entries()]
    .map(([word, reading]) => ({ word, reading, count: all.split(word).length - 1 }))
    .filter((x) => x.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 200);
  return counted.map((x) => formatWord({ word: x.word, reading: x.reading }));
};

/* ------------------------------------------------------------ 文体（声で日記を本人の書き方に寄せる） */
export interface DiaryStyle {
  /** 文体の説明書（Gemini が過去の日記から作る。本人が直せる） */
  guide: string;
  /** 見本（本人の実際の日記から選んだもの） */
  samples: string[];
}

/** 見本の候補：新しい日記から、短すぎず長すぎないものを、日にちを散らして選ぶ */
export const pickStyleSamples = (entries: DiaryEntry[], count: number, minLen = 60, maxLen = 400): DiaryEntry[] => {
  const ok = [...entries]
    .filter((e) => e.text.trim().length >= minLen && e.text.trim().length <= maxLen)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (ok.length <= count) return ok;
  const pool = ok.slice(0, Math.max(count * 6, 60)); // 最近の書き方を優先
  const step = pool.length / count;
  return Array.from({ length: count }, (_, i) => pool[Math.floor(i * step)]);
};

export const STYLE_SAMPLE_COUNT = 5;

/** 過去の日記から文体の説明書を作る（読ませるのは選んだ40件ほど、1〜2万字） */
export const buildStyle = async (ask: Ask, entries: DiaryEntry[]): Promise<DiaryStyle> => {
  const reading = pickStyleSamples(entries, 40);
  if (reading.length === 0) throw new Error("見本にできる日記がありません");
  const guide = (
    await ask([{ text: reading.map((e) => `---\n${e.text.trim()}`).join("\n") }], {
      system:
        "これは一人の人の日記です。この人の書き方を、別の人がまねて書けるように説明してください。" +
        "一人称、文の終わり方（語尾）、話し言葉か書き言葉か、方言、よく使う言い回し、！や笑・絵文字などの記号、改行の仕方、1日の長さ、書く順番、を短い箇条書きで15行以内。" +
        "内容（出来事や人）は書かず、書き方だけを書きます。前置きは書かず、箇条書きだけを出してください。",
    })
  ).trim();
  const samples = pickStyleSamples(entries, STYLE_SAMPLE_COUNT, 80, 300).map((e) => e.text.trim());
  return { guide, samples };
};

/** 文体を指示に足す */
export const styleHint = (style: DiaryStyle | null): string => {
  if (!style || (!style.guide.trim() && style.samples.length === 0)) return "";
  return (
    "\n\nこの人の日記の書き方に合わせてください（内容はまねず、書き方だけ）。" +
    (style.guide.trim() ? `\n書き方の説明：\n${style.guide.trim()}` : "") +
    (style.samples.length ? `\n本人の日記の見本：\n${style.samples.map((s) => `---\n${s}`).join("\n")}` : "")
  );
};

export const normalizeStyle = (v: unknown): DiaryStyle | null => {
  if (!v || typeof v !== "object") return null;
  const o = v as { guide?: unknown; samples?: unknown };
  return { guide: typeof o.guide === "string" ? o.guide : "", samples: Array.isArray(o.samples) ? o.samples.filter((x): x is string => typeof x === "string") : [] };
};

/* ------------------------------------------------------------ 単語帳の意味を推測する（2026-12-21） */
/** 日記でその言葉が出てくるところを少し抜く（前後 40 字、3 か所まで、新しい日記から） */
export const wordSnippets = (word: string, entries: DiaryEntry[], max = 3): string[] => {
  const out: string[] = [];
  for (const e of [...entries].sort((a, b) => b.date.localeCompare(a.date))) {
    const t = e.text.replace(/\s+/g, " ");
    const i = t.indexOf(word);
    if (i < 0) continue;
    out.push(t.slice(Math.max(0, i - 40), i + word.length + 40));
    if (out.length >= max) break;
  }
  return out;
};

/**
 * 意味が空の言葉だけ、日記での使われ方（と家族の続柄）から短い意味を推測する。
 * 返すのは 言葉 → 意味。わからないものは入れない。軽いモデルで 40 語ずつ。
 */
export const guessWordMeanings = async (
  ask: Ask,
  words: string[],
  entries: DiaryEntry[],
  familyNote = "",
  onProgress?: (done: number, total: number) => void,
): Promise<Record<string, string>> => {
  const targets = [...new Set(words.map((w) => parseWord(w).word).filter(Boolean))];
  const out: Record<string, string> = {};
  const size = 40;
  for (let i = 0; i < targets.length; i += size) {
    onProgress?.(i, targets.length);
    const chunk = targets.slice(i, i + size);
    const body = chunk.map((w) => `■ ${w}\n${wordSnippets(w, entries).map((s) => `・…${s}…`).join("\n") || "・（日記に出てこない）"}`).join("\n");
    const res = parse<{ items?: unknown }>(
      await ask([{ text: `${familyNote ? `家族：${familyNote}\n\n` : ""}${body}` }], {
        system:
          "これは一人の人の日記に出てくる言葉と、日記の中での使われ方です。それぞれの言葉が何なのか（誰か・どんな場所か・何か）を、日記から推測して短く書いてください。" +
          "例：「妻」「長女のあだ名」「職場の先輩」「近所のスーパー」「子どもの習い事の先生」。15字以内。書いた本人から見た関係で。" +
          "日記から推測できないものは入れません。" +
          '形式：{"items":[{"word":"…","meaning":"…"}]}',
        json: true,
        model: "lite",
      }),
    );
    for (const it of Array.isArray(res?.items) ? res.items : []) {
      const o = it as { word?: unknown; meaning?: unknown };
      if (typeof o.word !== "string" || typeof o.meaning !== "string") continue;
      const w = o.word.trim();
      const m = o.meaning.replace(/[\r\n：]+/g, " ").trim().slice(0, 30);
      if (chunk.includes(w) && m) out[w] = m;
    }
  }
  onProgress?.(targets.length, targets.length);
  return out;
};

/* ------------------------------------------------------------ 日記から「年表」候補（2026-12-22） */
export interface TimelineCandidate {
  kind: "life" | "growth";
  date: string;
  title: string;
  detail: string;
  /** 関係する人の id（family の id。自分は "self"） */
  people: string[];
  /** 子どもの成長のときの子ども */
  childId?: string;
  tags: string[];
}

const LIFE_TAG_IDS = ["turning_point", "family", "work", "hobby", "other"];
const GROWTH_TAG_IDS = ["daily", "event", "skill", "dialogue", "other"];

/** 日記1件から、年表に残す候補を出す（話題ごとに広めに最大10件。選ぶのは本人。いきなり登録はしない） */
export const timelineCandidates = async (ask: Ask, entry: DiaryEntry, family: Array<{ id: string; name: string; role: string }>, words: string[] = []): Promise<TimelineCandidate[]> => {
  if (!entry.text.trim()) return [];
  const famLine = family.map((p) => `${p.id}=${p.role === "self" ? "自分（書いた本人）" : p.name}${p.role === "child" ? "（子ども）" : p.role === "partner" ? "（配偶者）" : ""}`).join("、");
  const res = parse<{ items?: unknown }>(
    await ask([{ text: `日記の日付：${entry.date}\n家族（id=名前）：${famLine}\n日記：\n${entry.text.slice(0, 8000)}` }], {
      system:
        "家族の年表に残す候補を、日記から作ります。年表は、あとで見返したい出来事・節目・初めてのこと・子どもの成長・仕事の動き・感じたことを残すものです。" +
        "残すかどうかは本人が選ぶので、絞りすぎないでください。日記に出てくる話題は、小さなことでも話題ごとに分けて全部候補にします（最大10件、年表に向く順）。同じ話題は1件にまとめます。" +
        "title は年表の見出しで、30字以内の言い切り（例「初めて家族でキャンプ」）。detail はくわしく（1〜2文、なければ空）。書いた本人の言葉や口調をなるべく生かし、日記に無いことは足しません。" +
        "date は基本は日記の日付。日記の中で別の日のことだと明らかならその日（YYYY-MM-DD）。" +
        "people は関係する家族の id（本人のことなら self）。kind は、子ども1人ができるようになったこと・言ったこと・行事など、その子の成長の記録なら growth にして childId にその子の id、それ以外は life。" +
        `tags は life なら ${LIFE_TAG_IDS.join("/")}、growth なら ${GROWTH_TAG_IDS.join("/")} から0〜2個。` +
        '形式：{"items":[{"kind":"life","date":"YYYY-MM-DD","title":"…","detail":"…","people":["self"],"childId":null,"tags":["family"]}]}' +
        wordsHint(words),
      json: true,
    }),
  );
  const ids = new Set(family.map((p) => p.id));
  const children = new Set(family.filter((p) => p.role === "child").map((p) => p.id));
  const out: TimelineCandidate[] = [];
  for (const raw of Array.isArray(res?.items) ? res.items : []) {
    const o = raw as Record<string, unknown>;
    const title = typeof o.title === "string" ? o.title.trim().slice(0, 60) : "";
    if (!title) continue;
    const date = typeof o.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : entry.date;
    const people = Array.isArray(o.people) ? [...new Set(o.people.filter((x): x is string => typeof x === "string" && ids.has(x)))] : [];
    const childId = typeof o.childId === "string" && children.has(o.childId) ? o.childId : undefined;
    const kind: "life" | "growth" = o.kind === "growth" && childId ? "growth" : "life";
    const allowed = kind === "growth" ? GROWTH_TAG_IDS : LIFE_TAG_IDS;
    const tags = Array.isArray(o.tags) ? [...new Set(o.tags.filter((x): x is string => typeof x === "string" && allowed.includes(x)))].slice(0, 2) : [];
    out.push({ kind, date, title, detail: typeof o.detail === "string" ? o.detail.trim() : "", people: people.length > 0 ? people : ["self"], childId, tags });
  }
  return out.slice(0, 10);
};
