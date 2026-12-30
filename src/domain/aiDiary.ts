// src/domain/aiDiary.ts — 日記と Gemini の受け渡し（2026-12-20）。Gemini を呼ぶ部分は渡された関数に任せる（テストしやすいように）
import { kidFields, kidsOf, type Whose } from "./growth";
import type { DiaryEntry, GrowthLog, GrowthTag, TodoItem, TodoRepeat } from "./models";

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

/* ------------------------------------------------------------------ 日記を探す（聞くところは selfAsk.ts） */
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

const GROWTH_TAG_IDS: GrowthTag[] = ["daily", "event", "skill", "dialogue", "other"];

/* ------------------------------------------------------------ 日記を保存したあとの候補（ToDo と、子どもの成長） */
export interface TodoCandidate {
  title: string;
  due?: string;
}

const TODO_RULES =
  "書いた本人がこれからやらなければいけないこと（買う・払う・連絡する・予約する・持っていく など）だけを抜き出します。" +
  "もう済んだこと、ほかの人がやること、ただの感想は入れません。無ければ空にします。" +
  "title は「おむつを買う」のように短く。期限が日記からわかれば due に YYYY-MM-DD、わからなければ null。最大5件。";

/** 日記から「子どもの成長」に残したい話（2026-12-29 本人「日記つけたあとも、成長記録に残すべき事項はおすすめする」） */
export interface GrowthCandidate extends Whose {
  title: string;
  detail: string;
  tags: GrowthTag[];
}

const GROWTH_RULES =
  "子ども本人の成長として、何年もあとに読み返したい話だけを選びます。選ぶのは、初めてできたこと・急にできるようになったこと、その子が言った忘れたくない言葉、発表会や入園などの行事、その子らしさがはっきり出た出来事です。" +
  "子どもの名前が出てくるだけの話、いつもの世話や遊び・食事・お出かけ、体調や通院、大人の予定や感想は選びません。迷ったら選ばないでください。ほとんどの日は空です。最大2件。" +
  "日記に書いてあることだけを使い、想像や感想を足しません。だれの話かはっきりしないものは選びません。" +
  "title は20字くらいまでの言い切り（言葉なら「」でそのまま）。quote には、もとになった日記の文（1〜2文）を1文字も変えずに抜き出します。" +
  "「もう残した記録」と同じ話は選びません。";

const flat = (t: string): string => t.replace(/[\s、。，．,.!！?？「」『』（）()・…ー〜~]/g, "").toLowerCase();
const pairs = (t: string): Set<string> => new Set(Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2)));

/** もう成長に残してある話か（同じ子の、近い日の記録とくらべる。言い回しが少しちがっても同じ話とみなす） */
export const alreadyKept = (c: Pick<GrowthCandidate, "childId" | "childIds" | "title" | "detail">, date: string, logs: Array<Pick<GrowthLog, "childId" | "childIds" | "date" | "content">>): boolean => {
  const day = Date.parse(date);
  const title = flat(c.title);
  const mine = pairs(title);
  const mineIds = kidsOf(c);
  return logs.some((g) => {
    if (!kidsOf(g).some((id) => mineIds.includes(id)) || !(Math.abs(Date.parse(g.date) - day) <= 4 * 86_400_000)) return false;
    const text = flat(g.content);
    const head = flat(g.content.split("\n")[0]);
    if (title && (text.includes(title) || (head.length >= 4 && flat(c.title + c.detail).includes(head)))) return true;
    const theirs = pairs(text);
    const hit = [...mine].filter((p) => theirs.has(p)).length;
    return mine.size >= 3 && hit / mine.size >= 0.6;
  });
};

/**
 * 保存した日記から、ToDo の候補と、子どもの成長に残したい話を1回で聞く（鍵の使用量を増やさないように、1回にまとめる）。
 * children が空なら ToDo だけ。
 */
export const diaryCandidates = async (
  ask: Ask,
  entry: DiaryEntry,
  today: string,
  existing: TodoItem[],
  children: Array<{ id: string; name: string }> = [],
  logs: GrowthLog[] = [],
): Promise<{ todos: TodoCandidate[]; growth: GrowthCandidate[] }> => {
  if (!entry.text.trim()) return { todos: [], growth: [] };
  const kids = children.length > 0;
  const day = Date.parse(entry.date);
  const kept = logs.filter((g) => children.some((c) => kidsOf(g).includes(c.id)) && Math.abs(Date.parse(g.date) - day) <= 7 * 86_400_000).slice(0, 12);
  const res = parse<{ todos?: unknown; growth?: unknown }>(
    await ask(
      [
        {
          text:
            `日記の日付：${entry.date}（今日は${today}）\n` +
            (kids ? `子ども（id=名前）：${children.map((c) => `${c.id}=${c.name}`).join("、")}\n` : "") +
            (kids && kept.length > 0 ? `もう残した記録：\n${kept.map((g) => `・${children.filter((c) => kidsOf(g).includes(c.id)).map((c) => c.name).join("と")}：${g.content.replace(/\s+/g, " ").slice(0, 60)}`).join("\n")}\n` : "") +
            `日記：\n${entry.text}`,
        },
      ],
      {
        system: kids
          ? `日記から、次の2つを別々に抜き出します。\n【todos】${TODO_RULES}\n【growth】${GROWTH_RULES}tags は ${GROWTH_TAG_IDS.join("/")}（日常/行事/できること/言葉/その他）から1個。` +
            '\n形式：{"todos":[{"title":"…","due":null}],"growth":[{"childId":"…","title":"…","quote":"…","tags":["dialogue"]}]}'
          : `日記の中から、${TODO_RULES}形式：{"todos":[{"title":"…","due":null}]}`,
        json: true,
      },
    ),
  );
  const open = new Set(existing.filter((t) => !t.doneAt).map((t) => t.title.trim()));
  const todos: TodoCandidate[] = [];
  for (const t of Array.isArray(res?.todos) ? res.todos : []) {
    const o = (t ?? {}) as { title?: unknown; due?: unknown };
    if (typeof o.title !== "string" || !o.title.trim() || open.has(o.title.trim())) continue;
    const c: TodoCandidate = { title: o.title.trim().slice(0, 60) };
    if (typeof o.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.due) && o.due >= today) c.due = o.due;
    todos.push(c);
  }
  const growth: GrowthCandidate[] = [];
  const text = flat(entry.text);
  for (const t of kids && Array.isArray(res?.growth) ? res.growth : []) {
    const o = (t ?? {}) as Record<string, unknown>;
    const title = typeof o.title === "string" ? o.title.trim().slice(0, 60) : "";
    const said = typeof o.quote === "string" ? o.quote.trim() : "";
    const quote = flat(said);
    const head = flat(title);
    // もとの文が日記に無いもの（AIが足した話）と、だれのことか分からないものは出さない
    if (!title || quote.length < 4 || !text.includes(quote) || !children.some((c) => c.id === o.childId)) continue;
    const c: GrowthCandidate = {
      childId: o.childId as string,
      title,
      // 説明は、日記の文をそのまま（見出しとほとんど同じなら付けない）
      detail: quote.includes(head) && quote.length - head.length <= 5 ? "" : said.slice(0, 300),
      tags: (Array.isArray(o.tags) ? o.tags : []).filter((x): x is GrowthTag => GROWTH_TAG_IDS.includes(x as GrowthTag)).slice(0, 1),
    };
    if (alreadyKept(c, entry.date, logs)) continue;
    // 同じ話を子どもごとに分けて出してきたら、1件にまとめて、だれのに並べる
    const twin = growth.find((x) => x.title === c.title);
    if (twin) Object.assign(twin, kidFields(children.map((x) => x.id).filter((id) => id === c.childId || kidsOf(twin).includes(id))));
    else growth.push(c);
  }
  return { todos: todos.slice(0, 5), growth: growth.slice(0, 2) };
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
    const allowed: string[] = kind === "growth" ? GROWTH_TAG_IDS : LIFE_TAG_IDS;
    const tags = Array.isArray(o.tags) ? [...new Set(o.tags.filter((x): x is string => typeof x === "string" && allowed.includes(x)))].slice(0, 2) : [];
    out.push({ kind, date, title, detail: typeof o.detail === "string" ? o.detail.trim() : "", people: people.length > 0 ? people : ["self"], childId, tags });
  }
  return out.slice(0, 10);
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
