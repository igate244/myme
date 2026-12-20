// src/domain/selfAsk.ts — 自分についてAIに聞く（2026-12-20 夜、本人「このアプリ全ての記録をもとに。熟考モードで細かく深く」）
//
// MYME の記録をまとめて1つの「本人の資料」にし、日記と一緒に渡して答えてもらう。入口はじぶんタブ。
//   * ふつう：資料＋質問に関係しそうな日記（要約があれば要約で選び、なければ言葉で探して足りない分は満遍なく）→ 普通のモデル。数円
//   * 熟考：資料＋日記の要約ほぼ全部（なければ日記を満遍なく12万字）＋関係しそうな日記の本文 → 上位モデル（考える時間をとる）。数十円
// 費用は押す前に目安を出す。答えは記録にあることだけを根拠に。医療的な判断はしない。
import type { DiaryEntry, LifeLog, StrategyItem, TodoItem, BucketItem, LegacyItem, UserProfile, FamilyMember } from "./models";
import { peopleContext, type Person } from "./people";
import type { BodyDay } from "./body";
import type { Ask } from "./aiDiary";
import { pickEntries, wordsHint } from "./aiDiary";
import { indexCoverage, indexLine, type DiaryIndex } from "./diaryIndex";
import { sampleDiary } from "./selfBook";
import { BOXES, COLLECTION_CATS, QUESTIONS, type SelfQA } from "./selfQA";
import { readingHint, type ReadBook } from "./readingLog";
import { inputStats, statsHint, mergeReading, type DailyInputs } from "./dailyInput";
import { repeatLabel } from "./todos";

export interface SelfData {
  today: string;
  profile: UserProfile | null;
  qa: SelfQA;
  books: ReadBook[];
  readingByDate: Record<string, string>;
  inputs: DailyInputs;
  ratings: Record<string, number>;
  body: BodyDay[];
  todos: TodoItem[];
  buckets: BucketItem[];
  letters: LegacyItem[];
  lifeLogs: LifeLog[];
  strategies: StrategyItem[];
  family: FamilyMember[];
  /** 人間図鑑から取り込んだ人と関係（日記に出てくる人が誰かわかるように） */
  people?: Person[];
}

const clip = (s: string | undefined, n: number): string => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** MYME の記録を、AIに渡す1つの資料にする（日記は別） */
export const buildSelfContext = (d: SelfData, opts: { deep?: boolean } = {}): string => {
  const deep = Boolean(opts.deep);
  const out: string[] = [];
  const sec = (title: string, lines: string[]): void => {
    const body = lines.filter(Boolean);
    if (body.length) out.push(`■ ${title}\n${body.join("\n")}`);
  };

  // 本人と家族
  const p = d.profile;
  sec("本人", [p?.birthDate ? `- 生年月日：${p.birthDate}` : "", p?.location ? `- 住んでいるところ：${p.location}` : ""]);
  sec(
    "家族",
    d.family.map((m) => `- ${m.name}（${m.role === "partner" ? "パートナー" : m.role === "other" ? "家族" : "子ども"}${m.birthDate ? `、${m.birthDate}生まれ` : ""}）`),
  );
  if (d.people?.length) sec("まわりの人（日記に出てくる人が誰か。区分・自分との関係・所属）", peopleContext(d.people).split("\n").map((l) => `- ${l}`));

  // じぶん（質問カードの答え・価値観・好きなもの）
  if (d.qa.summary) sec("ひと言でいうと（CORE）", [d.qa.summary]);
  for (const b of BOXES) {
    sec(
      `CORE：${b.label}`,
      QUESTIONS.filter((q) => q.box === b.id).map((q) => {
        const a = d.qa.answers[q.id];
        if (a?.mine) return `- ${q.text} → ${a.mine}`;
        if (a?.ai) return `- ${q.text} → ${a.ai}（AIが日記から推測した下書き。本人は未確認）`;
        return "";
      }),
    );
  }
  if (d.qa.values.length) sec("大事にしている価値観（大事な順）", [d.qa.values.map((v, i) => `${i + 1}.${v}`).join(" ")]);
  sec(
    "好きなものの一覧",
    COLLECTION_CATS.map((c) => {
      const items = d.qa.collection.filter((x) => x.cat === c.id).map((x) => (x.note ? `${x.title}（${clip(x.note, 30)}）` : x.title));
      return items.length ? `- ${c.label}：${items.join("、")}` : "";
    }),
  );
  if (d.qa.prescription) sec("調子が落ちたときに効きそうなもの（前にAIが出したもの）", [d.qa.prescription]);

  // 自己分析（前の形）・真理・名言
  const pf: Array<[keyof UserProfile, string]> = [
    ["fuel", "燃料（喜び）"],
    ["rules", "矜持（怒り）"],
    ["envy", "渇望（嫉妬）"],
    ["surface", "建前"],
    ["deep", "本音"],
    ["strengths", "強み"],
    ["weaknesses", "弱み"],
    ["mindDecision", "判断ロジック"],
    ["mindLearning", "学習スタイル"],
    ["socialStyle", "対人・交流"],
  ];
  sec("自己分析（前に書いたもの）", pf.map(([k, label]) => (typeof p?.[k] === "string" && String(p[k]).trim() ? `- ${label}：${clip(String(p[k]), deep ? 300 : 150)}` : "")));
  sec(
    "真理図鑑（自分で見つけた真理）",
    d.strategies
      .filter((s) => s.kind !== "quote" && (s.title || s.detail))
      .slice(0, deep ? 80 : 30)
      .map((s) => `- ${clip(s.kind === "definition" ? `${s.title}：${s.detail ?? ""}` : s.title, 120)}${s.pinned ? "（大事）" : ""}`),
  );
  sec(
    "好きな名言",
    d.strategies
      .filter((s) => s.kind === "quote")
      .slice(0, deep ? 50 : 20)
      .map((s) => `- 「${clip(s.title, 100)}」${s.source ? ` ${clip(s.source, 30)}` : ""}`),
  );

  // 読書記録
  const rh = readingHint(d.books);
  if (rh) {
    const list = [...d.books]
      .sort((a, b) => (b.finishes.at(-1)?.date ?? "").localeCompare(a.finishes.at(-1)?.date ?? ""))
      .slice(0, deep ? 400 : 120)
      .map((b) => {
        const last = b.finishes.at(-1)?.date;
        const extra = deep && b.note ? `｜感想：${clip(b.note, 120)}` : "";
        return `- ${b.kind === "comic" ? "[漫画]" : "[本]"}${b.title}${b.authors.length ? `／${b.authors.join("・")}` : ""}${b.score !== undefined ? `／${b.score}点` : ""}${last ? `／読了${last}${b.finishes.length > 1 ? `ほか${b.finishes.length}回` : ""}` : ""}${b.tags.length ? `／${b.tags.join("・")}` : ""}${extra}`;
      });
    sec("読書記録（読み終えた本・漫画）", [rh, ...list]);
  }

  // インプットと調子・からだ
  const st = statsHint(inputStats(mergeReading(d.inputs, d.readingByDate), d.ratings, deep ? 20 : 10));
  if (st) sec("インプット（本・曲・映画・言葉）と調子", [st]);
  const rated = Object.entries(d.ratings).filter(([k]) => k >= addDaysStr(d.today, -120));
  if (rated.length) {
    const n = (v: number): number => rated.filter(([, r]) => r === v).length;
    sec("その日の調子（3段階、最近120日）", [`- いい ${n(3)}日・ふつう ${n(2)}日・いまいち ${n(1)}日`]);
  }
  if (d.body.length) {
    const byMonth = new Map<string, BodyDay[]>();
    for (const b of d.body) byMonth.set(b.date.slice(0, 7), [...(byMonth.get(b.date.slice(0, 7)) ?? []), b]);
    sec(
      "からだ（スマートバンド、月の平均）",
      [...byMonth.entries()].sort().map(([m, list]) => {
        const avg = (f: (b: BodyDay) => number | null): number | null => {
          const v = list.map(f).filter((x): x is number => typeof x === "number");
          return v.length ? Math.round(v.reduce((a, c) => a + c, 0) / v.length) : null;
        };
        const sleep = avg((b) => b.sleepMin);
        const steps = avg((b) => b.steps);
        return `- ${m}：${sleep !== null ? `睡眠 ${Math.floor(sleep / 60)}時間${sleep % 60}分` : ""}${steps !== null ? `・歩数 ${steps}` : ""}`;
      }),
    );
  }

  // 年表（ライフログ）・これから・ToDo
  sec(
    "年表（人生の出来事）",
    [...d.lifeLogs]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-(deep ? 400 : 120))
      .map((l) => `- ${l.date} ${clip(l.title, 60)}${deep && l.detail ? `：${clip(l.detail, 100)}` : ""}`),
  );
  sec(
    "VISION（人生でやりたいこと）",
    d.buckets.map((b) => `- ${b.title}${b.deadline ? `（${b.deadline}まで）` : ""}【${b.status === "done" ? "できた" : b.status === "doing" ? "やっている" : "まだ"}】`),
  );
  sec(
    "未来への手紙（題名だけ）",
    d.letters.map((l) => `- ${clip(l.title, 50)}${l.openDate ? `（${l.openDate}にひらく）` : ""}`),
  );
  sec(
    "ToDo（まだのもの）",
    d.todos.filter((t) => !t.doneAt).map((t) => `- ${t.title}${t.due ? `（${t.due}）` : ""}${t.repeat ? `（${repeatLabel(t.repeat)}）` : ""}${t.important ? "【重要】" : ""}`),
  );
  return out.join("\n\n");
};

const addDaysStr = (date: string, n: number): string => {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const line = (e: DiaryEntry, note?: string): string => `[${e.date}] ${e.text.replace(/\s+/g, " ").trim()}${note ? `（${note}）` : ""}`;

export interface SelfAskInput {
  question: string;
  context: string;
  entries: DiaryEntry[];
  idx: DiaryIndex;
  notes: Record<string, string>;
  today: string;
  words?: string[];
}

export interface SelfPlan {
  mode: "normal" | "deep";
  /** 送る文字数（だいたい） */
  chars: number;
  /** 費用の目安（円） */
  yen: number;
}

/** 費用の目安。ふつう：Flash（入力$1.5・出力$9/100万）、熟考：Pro（入力$2・出力$12、考える分も出力）。1ドル155円 */
export const estimateSelfAsk = (contextChars: number, entries: DiaryEntry[], idx: DiaryIndex, mode: "normal" | "deep"): SelfPlan => {
  const indexChars = Object.keys(idx).length * 48;
  const hasIndex = indexCoverage(entries, idx) >= 0.3;
  if (mode === "normal") {
    const chars = Math.min(contextChars, 40000) + 50000 + (hasIndex ? Math.min(indexChars, 120000) : 0);
    // 要約から選ぶのは軽いモデル（$0.25）
    const usd = ((Math.min(contextChars, 40000) + 50000) * 0.8 * 1.5 + (hasIndex ? Math.min(indexChars, 120000) * 0.8 * 0.25 : 0) + 2500 * 9) / 1_000_000;
    return { mode, chars, yen: Math.max(1, Math.round(usd * 155)) };
  }
  const chars = Math.min(contextChars, 60000) + (hasIndex ? Math.min(indexChars, 120000) : 120000) + 40000;
  const usd = (chars * 0.8 * 2 + 12000 * 12) / 1_000_000;
  return { mode, chars, yen: Math.max(1, Math.round(usd * 155)) };
};

const SYSTEM = (today: string, deep: boolean): string =>
  `あなたは本人のことをよく知る相談相手です。今日は${today}。本人の記録（MYME というアプリの全部の記録と日記）を読んで、本人の質問に答えます。\n` +
  "・記録に書いてあることだけを根拠にする。推測するときは「たぶん」と言い、どの記録からそう思ったかを添える\n" +
  "・根拠にした日記の日付は dates に入れる（記録にある日付だけ）\n" +
  "・体調や心のことは記録どおりに扱い、病気の診断や医療的な判断はしない\n" +
  "・話し言葉で、本人に語りかけるように\n" +
  (deep
    ? "・熟考モード：時間をかけて、複数の記録を突き合わせて深く考える。見出しを付けて細かく答え、意外な共通点・時期による変化・本人が気づいていなさそうなことにも触れる。最後に一言でまとめる\n"
    : "・ふつうモード：要点を短く。必要なら箇条書き\n") +
  '形式：{"answer":"本文（改行してよい）","dates":["YYYY-MM-DD"]}';

const parseAnswer = (text: string, known: Set<string>): { answer: string; dates: string[] } => {
  try {
    const r = JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "")) as { answer?: unknown; dates?: unknown };
    const answer = typeof r.answer === "string" && r.answer.trim() ? r.answer.trim() : "うまく答えられなかった。もう一度聞いてみて。";
    const dates = Array.isArray(r.dates) ? [...new Set(r.dates.filter((d): d is string => typeof d === "string" && known.has(d)))].sort() : [];
    return { answer, dates };
  } catch {
    return { answer: text.trim() || "うまく答えられなかった。もう一度聞いてみて。", dates: [] };
  }
};

/** 質問から、日記を探す言葉と期間を出してもらう（軽いモデル、日記は送らない） */
const keywordsFor = async (ask: Ask, question: string, today: string, words: string[]): Promise<{ keywords: string[]; from?: string; to?: string }> => {
  try {
    const raw = await ask(
      [
        {
          text:
            `今日は${today}。次の質問に答えるために、日本語の日記から文字の一致で探します。日記に出てきそうな言葉を15〜30個、JSONで。` +
            `名前は呼び名や略し方も。期間がはっきりしていれば from / to（YYYY-MM-DD）も。形式：{"keywords":[],"from":null,"to":null}${wordsHint(words)}\n質問：${question}`,
        },
      ],
      { json: true, model: "lite" },
    );
    const r = JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "")) as { keywords?: unknown; from?: unknown; to?: unknown };
    return {
      keywords: Array.isArray(r.keywords) ? r.keywords.filter((k): k is string => typeof k === "string") : [],
      from: typeof r.from === "string" ? r.from : undefined,
      to: typeof r.to === "string" ? r.to : undefined,
    };
  } catch {
    return { keywords: question.split(/[\s、。？?]+/).filter((w) => w.length >= 2) };
  }
};

/** 関係しそうな日記を集める。言葉で探して少なければ、満遍なく抜いた日記で足す（少ない件数で諦めない） */
export const gatherDiary = (entries: DiaryEntry[], keywords: string[], range: { from?: string; to?: string }, maxChars: number): DiaryEntry[] => {
  const picked = pickEntries(entries, keywords, { ...range, maxChars: Math.round(maxChars * 0.7) });
  const used = picked.reduce((n, e) => n + e.text.length, 0);
  if (used >= maxChars * 0.5) return picked;
  const have = new Set(picked.map((e) => e.id));
  const rest = sampleDiary(entries.filter((e) => !have.has(e.id)), maxChars - used);
  return [...picked, ...rest].sort((a, b) => a.date.localeCompare(b.date));
};

export interface SelfAnswer {
  answer: string;
  dates: string[];
  mode: "normal" | "deep";
  diaryCount: number;
}

export const askSelf = async (ask: Ask, inp: SelfAskInput, mode: "normal" | "deep"): Promise<SelfAnswer> => {
  const deep = mode === "deep";
  const known = new Set(inp.entries.map((e) => e.date));
  const kw = await keywordsFor(ask, inp.question, inp.today, inp.words ?? []);
  const hasIndex = indexCoverage(inp.entries, inp.idx) >= 0.3;
  const context = inp.context.slice(0, deep ? 60000 : 40000);

  if (!deep) {
    // ふつう：要約があれば軽いモデルで日を選び、言葉で探したものと合わせる
    let chosen: DiaryEntry[] = gatherDiary(inp.entries, kw.keywords, kw, 50000);
    if (hasIndex) {
      const lines = Object.values(inp.idx)
        .sort((a, b) => a.d.localeCompare(b.d))
        .map((i) => indexLine(i, inp.notes[i.d]))
        .join("\n")
        .slice(-120000);
      try {
        const pick = await ask(
          [{ text: `今日は${inp.today}。下は日記の要約。質問に答えるのに本文を読むべき日を最大25日、JSONで。{"dates":[]}\n質問：${inp.question}\n\n${lines}` }],
          { json: true, model: "lite" },
        );
        const r = JSON.parse(pick.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "")) as { dates?: unknown };
        const want = new Set(Array.isArray(r.dates) ? r.dates.filter((d): d is string => typeof d === "string") : []);
        const byIndex = inp.entries.filter((e) => want.has(e.date));
        const have = new Set(byIndex.map((e) => e.id));
        chosen = [...byIndex, ...pickEntries(inp.entries.filter((e) => !have.has(e.id)), kw.keywords, { ...kw, maxChars: 30000 })].sort((a, b) => a.date.localeCompare(b.date));
      } catch {
        /* 要約から選べなければ言葉で探した分で答える */
      }
    }
    const res = await ask(
      [{ text: `本人の記録：\n${context}\n\n関係しそうな日記（${chosen.length}件）：\n${chosen.map((e) => line(e, inp.notes[e.date])).join("\n")}\n\n質問：${inp.question}` }],
      { system: SYSTEM(inp.today, false), json: true },
    );
    return { ...parseAnswer(res, known), mode, diaryCount: chosen.length };
  }

  // 熟考：要約ほぼ全部（なければ日記を満遍なく）＋関係しそうな日記の本文を、上位モデルで
  const overview = hasIndex
    ? Object.values(inp.idx)
        .sort((a, b) => a.d.localeCompare(b.d))
        .map((i) => indexLine(i, inp.notes[i.d]))
        .join("\n")
        .slice(-120000)
    : sampleDiary(inp.entries, 120000)
        .map((e) => line(e, inp.notes[e.date]))
        .join("\n");
  const detail = pickEntries(inp.entries, kw.keywords, { ...kw, maxChars: 40000 });
  const res = await ask(
    [
      {
        text:
          `本人の記録：\n${context}\n\n` +
          `日記の${hasIndex ? "要約（1日1行、10年分）" : "抜き出し（満遍なく）"}：\n${overview}\n\n` +
          `質問に関係しそうな日記の本文（${detail.length}件）：\n${detail.map((e) => line(e, inp.notes[e.date])).join("\n")}\n\n質問：${inp.question}`,
      },
    ],
    { system: SYSTEM(inp.today, true), json: true, model: "pro" },
  );
  return { ...parseAnswer(res, known), mode, diaryCount: hasIndex ? Object.keys(inp.idx).length : detail.length };
};

/** 「自分についてAIに聞く」の質問と答え（全部残す。Firestore の users/{uid}/selfAsk に1問1件） */
export interface SelfAskRecord extends SelfAnswer {
  id: string;
  q: string;
  /** 聞いた日（YYYY-MM-DD） */
  at: string;
  /** 聞いた時刻（並べ替え用） */
  createdAt: string;
  /** Gemini が返したトークン数から計算した実際の費用 */
  usage?: { input: number; output: number; yen: number };
  /** 押す前に出していた目安（円） */
  estimate?: number;
}

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export const normalizeSelfAskRecord = (raw: unknown): SelfAskRecord | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.q !== "string" || typeof r.answer !== "string" || !r.q.trim()) return null;
  const at = typeof r.at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.at) ? r.at : "";
  const id = typeof r.id === "string" && r.id ? r.id : `${at}-${r.q.slice(0, 12)}`;
  const u = r.usage as Record<string, unknown> | undefined;
  const usage = u && num(u.input) !== undefined && num(u.output) !== undefined && num(u.yen) !== undefined ? { input: num(u.input)!, output: num(u.output)!, yen: num(u.yen)! } : undefined;
  return {
    id,
    q: r.q,
    at,
    createdAt: typeof r.createdAt === "string" ? r.createdAt : `${at}T00:00:00`,
    answer: r.answer,
    dates: Array.isArray(r.dates) ? r.dates.filter((d): d is string => typeof d === "string") : [],
    mode: r.mode === "deep" ? "deep" : "normal",
    diaryCount: num(r.diaryCount) ?? 0,
    ...(usage ? { usage } : {}),
    ...(num(r.estimate) !== undefined ? { estimate: num(r.estimate) } : {}),
  };
};

/** 古い順に並べる（チャットは下が新しい） */
export const sortSelfAsk = (list: SelfAskRecord[]): SelfAskRecord[] => [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
