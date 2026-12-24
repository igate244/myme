// src/domain/selfQA.ts — じぶん＝質問に答えていく自分の説明書（2026-12-20 夜に作り直し）
//
// 本人の声：「好きに飛ぶけど正規の飛び方が分からない、親切じゃない」「好きなアーティストとかを集めて一覧で見たい」。
// 自分を客観的に見る本・アプリでよくある3つの仕組みを組み合わせた：
//   * 質問カード（Q&A日記・取扱説明書）：決まった質問に一言で答える。空欄はAIが日記から下書き
//   * 価値観カード：言葉を並べて大事な順に10個まで選ぶ（考え方の箱）
//   * コレクション：好きなアーティスト・本・食べものなどを名前だけ足して一覧に
// 一番上の「ひと言でいうと」は答えからAIがまとめる。保存は設定の selfQA（本人の Firestore だけ）。
import type { DiaryEntry, FavoriteItem } from "./models";
import type { Ask } from "./aiDiary";
import { sampleDiary } from "./selfBook";

export type BoxId = "likes" | "thinking" | "strengths" | "manual";

export interface Question {
  id: string;
  box: BoxId;
  text: string;
  hint?: string;
}

export const BOXES: Array<{ id: BoxId; label: string; icon: string; lead: string }> = [
  { id: "likes", label: "好きなもの", icon: "🎵", lead: "好きなものの一覧と、好きにまつわる質問" },
  { id: "thinking", label: "考え方", icon: "💭", lead: "大事にしている価値観と、考え方の質問" },
  { id: "strengths", label: "強みと弱み", icon: "⚖️", lead: "得意なこと・苦手なこと" },
  { id: "manual", label: "取扱説明書", icon: "📖", lead: "自分とうまく付き合うコツ（人に渡せる形）" },
];

/** 質問。id は保存に入るので変えないこと（文は直してよい） */
export const QUESTIONS: Question[] = [
  { id: "l1", box: "likes", text: "休みの日に一番やりたいことは？" },
  { id: "l2", box: "likes", text: "何時間でも話せる話題は？" },
  { id: "l3", box: "likes", text: "最近ハマっているものは？" },
  { id: "l4", box: "likes", text: "何度でも見返す・聞き返すものは？" },
  { id: "l5", box: "likes", text: "好きな食べもの・よく行く店は？" },
  { id: "l6", box: "likes", text: "落ち着く場所・好きな場所は？" },
  { id: "l7", box: "likes", text: "気持ちよくお金を使えるものは？" },
  { id: "t1", box: "thinking", text: "迷ったとき、何で決める？" },
  { id: "t2", box: "thinking", text: "よく思い出す言葉・座右の銘は？" },
  { id: "t3", box: "thinking", text: "許せないこと・腹が立つことは？" },
  { id: "t4", box: "thinking", text: "いちばん影響を受けた人・本・出来事は？" },
  { id: "t5", box: "thinking", text: "理想の1日は？" },
  { id: "t6", box: "thinking", text: "10年後、どうなっていたい？" },
  { id: "s1", box: "strengths", text: "人によく頼まれること・ほめられることは？" },
  { id: "s2", box: "strengths", text: "苦労せずにできてしまうことは？" },
  { id: "s3", box: "strengths", text: "つい後回しにすることは？" },
  { id: "s4", box: "strengths", text: "苦手なこと・避けたいことは？" },
  { id: "s5", box: "strengths", text: "やりがちな失敗のパターンは？" },
  { id: "s6", box: "strengths", text: "元気が出る方法は？" },
  { id: "m1", box: "manual", text: "機嫌がいいときのサインは？" },
  { id: "m2", box: "manual", text: "疲れているとき・機嫌が悪いときのサインは？" },
  { id: "m3", box: "manual", text: "そういうとき、どうしてもらうと助かる？" },
  { id: "m4", box: "manual", text: "言われるとうれしいことは？" },
  { id: "m5", box: "manual", text: "やめてほしいこと・地雷は？" },
  { id: "m6", box: "manual", text: "連絡や相談はどうしてくれると助かる？" },
  { id: "m7", box: "manual", text: "1日のリズムは？（朝型・夜型など）" },
];

export const VALUE_WORDS = [
  "家族", "自由", "挑戦", "安定", "成長", "健康", "お金", "仕事", "友情", "誠実",
  "楽しさ", "学び", "冒険", "創造", "貢献", "信頼", "時間", "静けさ", "達成", "認められること",
  "遊び", "思いやり", "正直", "責任", "自立", "好奇心", "美しさ", "効率", "つながり", "感謝",
  "ユーモア", "努力", "影響力", "リーダーシップ", "専門性", "平和", "伝統", "公平", "勇気", "シンプル",
];
export const VALUE_MAX = 10; // 本人「10個くらい選びたい、重要順」（12-20 夜。最初は5）

/** コレクションの種類。id は保存に入るので変えないこと */
export const COLLECTION_CATS: Array<{ id: string; label: string; icon: string; placeholder: string }> = [
  { id: "music", label: "音楽・アーティスト", icon: "🎵", placeholder: "例：好きなバンド・歌手・曲" },
  { id: "books", label: "本・漫画", icon: "📚", placeholder: "例：何度も読む本・漫画" },
  { id: "screen", label: "映画・アニメ・ドラマ", icon: "🎬", placeholder: "例：好きな映画・アニメ" },
  { id: "owarai", label: "お笑い・YouTube", icon: "🎤", placeholder: "例：好きな芸人・チャンネル" },
  { id: "food", label: "食べもの・お店", icon: "🍜", placeholder: "例：好きな料理・行きつけの店" },
  { id: "places", label: "場所・旅", icon: "🏞", placeholder: "例：好きな場所・行きたい場所" },
  { id: "people", label: "尊敬する人", icon: "🌟", placeholder: "例：憧れの人・影響を受けた人" },
  { id: "other", label: "そのほか", icon: "✳️", placeholder: "例：道具・ゲーム・スポーツ" },
];

export interface Answer {
  mine?: string;
  /** AIが日記から読んだ下書き */
  ai?: string;
}

export interface CollectionItem {
  id: string;
  cat: string;
  title: string;
  note?: string;
  createdAt: number;
}

export interface SelfQA {
  answers: Record<string, Answer>;
  /** 大事な順 */
  values: string[];
  collection: CollectionItem[];
  /** ひと言でいうと（AIがまとめたもの。自分で直せる） */
  summary?: string;
  summaryMine?: boolean;
  summaryDate?: string;
  /** AIが日記から下書きした日 */
  draftDate?: string;
  /** 調子が落ちたときに効きそうなもの（AI、インプットの記録から） */
  prescription?: string;
  prescriptionDate?: string;
  /** 見直しで残した、その時点の答え（古い順。同じ日は1つ。誕生日の前の日のほか、いつでも残せる：2026-12-21） */
  history?: SelfQASnapshot[];
  /** 見直しのToDoを一度足したか（消したあと勝手に足し直さないため） */
  reviewTodoAdded?: boolean;
}

/** その年の答え（見直しのときに残す） */
export interface SelfQASnapshot {
  /** 残した日（YYYY-MM-DD） */
  date: string;
  /** 質問 id → 答え（自分の答え。まだAIの下書きだけのものは ai: true） */
  answers: Record<string, { text: string; ai?: true }>;
  values: string[];
  summary?: string;
  /** なぜ見直したか（「定期更新」や、きっかけの出来事） */
  reason?: string;
}

/** 今の答えを、その日の答えとして残す（同じ日に残し直したら入れかえる） */
export const takeSnapshot = (qa: SelfQA, date: string, reason?: string): SelfQA => {
  const answers: SelfQASnapshot["answers"] = {};
  for (const [id, a] of Object.entries(qa.answers)) {
    if (a.mine) answers[id] = { text: a.mine };
    else if (a.ai) answers[id] = { text: a.ai, ai: true };
  }
  const why = reason?.trim();
  const snap: SelfQASnapshot = { date, answers, values: [...qa.values], ...(qa.summary ? { summary: qa.summary } : {}), ...(why ? { reason: why } : {}) };
  const rest = (qa.history ?? []).filter((h) => h.date !== date);
  return { ...qa, history: [...rest, snap].sort((a, b) => a.date.localeCompare(b.date)) };
};

/** 前に残した、その質問の答え（新しい順。before の日より前だけ） */
export const pastAnswers = (qa: SelfQA, id: string, before?: string): Array<{ date: string; text: string; ai?: true }> =>
  (qa.history ?? [])
    .filter((h) => !before || h.date < before)
    .map((h) => ({ date: h.date, ...h.answers[id] }))
    .filter((x): x is { date: string; text: string; ai?: true } => typeof x.text === "string" && x.text.length > 0)
    .reverse();

/** 誕生日の前の日（毎年の月日 MM-DD）。3/1 生まれは 2/28 */
export const dayBeforeBirthday = (birthDate: string): string | null => {
  const m = birthDate.match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(2001, Number(m[1]) - 1, Number(m[2]) - 1); // うるう年でない年で数える
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const emptySelfQA = (): SelfQA => ({ answers: {}, values: [], collection: [] });

const s = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export const normalizeSelfQA = (raw: unknown): SelfQA => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const answers: Record<string, Answer> = {};
  const ra = (r.answers && typeof r.answers === "object" ? r.answers : {}) as Record<string, Record<string, unknown>>;
  for (const [k, v] of Object.entries(ra)) {
    const a = { mine: s(v?.mine), ai: s(v?.ai) };
    if (a.mine || a.ai) answers[k] = a;
  }
  const values = (Array.isArray(r.values) ? r.values : []).map(s).filter((x): x is string => !!x);
  const collection: CollectionItem[] = (Array.isArray(r.collection) ? (r.collection as Array<Record<string, unknown>>) : [])
    .map((c) => ({ id: s(c?.id) ?? "", cat: s(c?.cat) ?? "other", title: s(c?.title) ?? "", note: s(c?.note), createdAt: typeof c?.createdAt === "number" ? c.createdAt : 0 }))
    .filter((c) => c.id && c.title);
  return {
    answers,
    values: [...new Set(values)].slice(0, VALUE_MAX),
    collection,
    summary: s(r.summary),
    summaryMine: r.summaryMine === true,
    summaryDate: s(r.summaryDate),
    draftDate: s(r.draftDate),
    prescription: s(r.prescription),
    prescriptionDate: s(r.prescriptionDate),
    history: (Array.isArray(r.history) ? (r.history as Array<Record<string, unknown>>) : [])
      .map((h) => {
        const date = s(h?.date) ?? "";
        const answers: SelfQASnapshot["answers"] = {};
        for (const [k, v] of Object.entries((h?.answers && typeof h.answers === "object" ? h.answers : {}) as Record<string, Record<string, unknown>>)) {
          const text = s(v?.text);
          if (text) answers[k] = v?.ai === true ? { text, ai: true } : { text };
        }
        const summary = s(h?.summary);
        const reason = s(h?.reason);
        return { date, answers, values: (Array.isArray(h?.values) ? h.values : []).map(s).filter((x): x is string => !!x), ...(summary ? { summary } : {}), ...(reason ? { reason } : {}) };
      })
      .filter((h) => /^\d{4}-\d{2}-\d{2}$/.test(h.date)),
    reviewTodoAdded: r.reviewTodoAdded === true,
  };
};

/** 箱ごとの答えた数 */
export const boxProgress = (qa: SelfQA, box: BoxId): { answered: number; drafts: number; total: number } => {
  const qs = QUESTIONS.filter((q) => q.box === box);
  return {
    answered: qs.filter((q) => qa.answers[q.id]?.mine).length,
    drafts: qs.filter((q) => !qa.answers[q.id]?.mine && qa.answers[q.id]?.ai).length,
    total: qs.length,
  };
};

/** 価値観カード：足す（VALUE_MAX まで。もうあれば何もしない） */
export const addValue = (values: string[], word: string): string[] =>
  values.includes(word) || values.length >= VALUE_MAX ? values : [...values, word];

/** 価値観の順番を1つ下げる */
export const lowerValue = (values: string[], word: string): string[] => {
  const i = values.indexOf(word);
  if (i < 0 || i >= values.length - 1) return values;
  const next = [...values];
  [next[i], next[i + 1]] = [next[i + 1], next[i]];
  return next;
};

/** 価値観の順番を1つ上げる */
export const raiseValue = (values: string[], word: string): string[] => {
  const i = values.indexOf(word);
  if (i <= 0) return values;
  const next = [...values];
  [next[i - 1], next[i]] = [next[i], next[i - 1]];
  return next;
};

const GENRE_CAT: Record<string, string> = { artist: "music", manga: "books", anime: "screen", movie: "screen", comedian: "owarai" };

/** 前の「好きなもの」（好き）をコレクションに写す。同じ名前はとばす */
export const favoritesToCollection = (favs: FavoriteItem[], current: CollectionItem[], makeId: () => string, now: number): CollectionItem[] => {
  const have = new Set(current.map((c) => `${c.cat}|${c.title}`));
  const add: CollectionItem[] = [];
  for (const f of favs) {
    if (f.feeling !== "like" || !f.title.trim()) continue;
    const cat = GENRE_CAT[f.genreId] ?? "other";
    const key = `${cat}|${f.title.trim()}`;
    if (have.has(key)) continue;
    have.add(key);
    add.push({ id: makeId(), cat, title: f.title.trim(), note: f.reason, createdAt: now });
  }
  return [...current, ...add];
};

const CARE =
  "守ること：体調・病気・心の不調は推測で書かない。家族や友だちなど他人の私的なことは書かず、名前も出さない（「家族」「子ども」と書く）。" +
  "日記にあることだけを根拠に、本人の口調に近い短い一言で（40字くらいまで）。日記から分からない質問は空にする。";

const parse = <T>(text: string): T | null => {
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "")) as T;
  } catch {
    return null;
  }
};

/** 空いている質問を、AIが日記から下書きする（日記を送る。1回20円くらい） */
export const draftAnswers = async (ask: Ask, entries: DiaryEntry[], qa: SelfQA, today: string, maxChars = 80000, extra = ""): Promise<SelfQA> => {
  const open = QUESTIONS.filter((q) => !qa.answers[q.id]?.mine);
  if (open.length === 0) throw new Error("空いている質問がない");
  const picked = sampleDiary(entries, maxChars);
  if (picked.length === 0) throw new Error("読める日記がまだない");
  const prompt =
    `下は一人の人の日記（${picked.length}件の抜き出し）。この人になったつもりで、質問に一言ずつ答えて。\n${CARE}\n\n質問：\n` +
    open.map((q) => `- ${q.id}: ${q.text}`).join("\n") +
    (extra ? `\n\n参考（本人の記録）：\n${extra}` : "") +
    `\n\nJSONだけで返す：{"answers":{"質問id":"答え"}}\n\n日記：\n` +
    picked.map((e) => `[${e.date}] ${e.text.replace(/\s+/g, " ").trim()}`).join("\n");
  const res = parse<{ answers?: Record<string, unknown> }>(await ask([{ text: prompt }], { json: true }));
  if (!res?.answers) throw new Error("うまく読めなかった");
  const answers = { ...qa.answers };
  for (const q of open) {
    const a = s(res.answers[q.id]);
    if (a) answers[q.id] = { ...answers[q.id], ai: a };
  }
  return { ...qa, answers, draftDate: today };
};

/** 答え・価値観・コレクションから「ひと言でいうと」をまとめる（日記は送らない。1円未満） */
export const summarize = async (ask: Ask, qa: SelfQA, today: string, extra = ""): Promise<Pick<SelfQA, "summary" | "summaryMine" | "summaryDate">> => {
  const lines: string[] = [];
  for (const q of QUESTIONS) {
    const a = qa.answers[q.id];
    const text = a?.mine ?? a?.ai;
    if (text) lines.push(`- ${q.text} → ${text}${a?.mine ? "" : "（AIの推測）"}`);
  }
  if (qa.values.length) lines.push(`- 大事にしている価値観（大事な順）：${qa.values.join("・")}`);
  for (const c of COLLECTION_CATS) {
    const items = qa.collection.filter((x) => x.cat === c.id).map((x) => x.title);
    if (items.length) lines.push(`- 好きな${c.label}：${items.slice(0, 10).join("、")}`);
  }
  if (lines.length < 3) throw new Error("答えがもう少し増えたらまとめられる");
  if (extra) lines.push(extra);
  const prompt =
    `一人の人が自分について答えたメモ。パッと「どんな人？」「何が好き？」と聞かれたときに見る、自己紹介の「ひと言でいうと」を作って。\n` +
    `1行目は一言（20字くらい）。そのあと「好きなもの」「考え方」「強み」を1文ずつ。本人の言葉を活かし、ほめすぎない。${CARE}\n\n` +
    lines.join("\n") +
    `\n\nJSONだけで返す：{"summary":"全部を改行でつないだ文"}`;
  const res = parse<{ summary?: unknown }>(await ask([{ text: prompt }], { json: true }));
  const summary = s(res?.summary);
  if (!summary) throw new Error("うまくまとめられなかった");
  return { summary, summaryMine: false, summaryDate: today };
};

/**
 * 調子が落ちたときの自分専用の処方箋（インプットの記録・好きなもの一覧・価値観から。日記は送らない。1円未満）
 * 本人のアイデア：「疲れているときに無意識に手に取る作品」「価値観が動いたきっかけ」から、今の自分に効くものを出す
 */
export const prescribe = async (ask: Ask, qa: SelfQA, stats: string, today: string): Promise<Pick<SelfQA, "prescription" | "prescriptionDate">> => {
  if (!stats) throw new Error("日記の画面の「インプット」がもう少したまったら出せる");
  const likes = COLLECTION_CATS.map((c) => {
    const items = qa.collection.filter((x) => x.cat === c.id).map((x) => x.title);
    return items.length ? `- 好きな${c.label}：${items.slice(0, 15).join("、")}` : "";
  }).filter(Boolean);
  const prompt =
    "一人の人の記録。調子が落ちたときに、この人に効きそうなもの（作品・曲・言葉・過ごし方）を3〜5個、理由を1文ずつ添えて出して。" +
    "記録にあるもの（とくに調子が落ちた日に手に取っていたもの・好きなもの）を中心に、似たものを1つ足してもいい。" +
    `医療的な助言はしない。体調や心の病気を推測しない。話し言葉で短く。\n\n${stats}\n${likes.join("\n")}` +
    (qa.values.length ? `\n- 大事にしている価値観：${qa.values.join("・")}` : "") +
    '\n\nJSONだけで返す：{"text":"・〇〇：理由\\n・〇〇：理由"}';
  const res = parse<{ text?: unknown }>(await ask([{ text: prompt }], { json: true }));
  const text = s(res?.text);
  if (!text) throw new Error("うまく出せなかった");
  return { prescription: text, prescriptionDate: today };
};

/**
 * 見直しで直した答えを入れて、その年の答えとして残す（2026-12-21）。
 * texts は 質問 id → 見直し画面の文。AIの下書きのまま触らなかったものは下書きのまま、直したものは自分の答えにする。
 */
export const applyReview = (qa: SelfQA, texts: Record<string, string>, date: string, reason: string): SelfQA => {
  const answers = { ...qa.answers };
  for (const [id, raw] of Object.entries(texts)) {
    const text = raw.trim();
    const prev = answers[id] ?? {};
    if (!text) {
      if (prev.mine) {
        const { mine: _m, ...rest } = prev;
        if (rest.ai) answers[id] = rest;
        else delete answers[id];
      }
      continue;
    }
    if (!prev.mine && prev.ai && text === prev.ai.trim()) continue; // 下書きのまま
    answers[id] = { ...prev, mine: text };
  }
  return takeSnapshot({ ...qa, answers }, date, reason);
};
