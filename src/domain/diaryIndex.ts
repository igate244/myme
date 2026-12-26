// src/domain/diaryIndex.ts — 日記の要約（索引）（2026-12-20 夜、本人の提案「保存時の軽量AIインデックス化」）
//
// 日記1件ごとに、軽いモデルで 1行要約・出てくる人・気持ち・初めての出来事・ハイライト を作って一緒にしまう。
//   * 保存したときにその1件だけ作る（本文が変わったら作り直す：本文のハッシュ x で見分ける）
//   * 過去の分は設定の「まとめて作る」から本人が押したときだけ（費用の目安を見せてから）
//   * 日記に聞くは、要約を全部読ませて日を選び → その日の本文を読み直して答える2段階。要約は細部が落ちるので、答えは必ず本文から
// 保存は users/{uid}/diaryIndex/{YYYY-MM} の items（本人の Firestore だけ）。
import type { DiaryEntry } from "./models";
import type { Ask } from "./aiDiary";
import { USUAL_MODEL, yenOf } from "./aiPrice";

export interface DiaryIndexItem {
  /** 日付 */
  d: string;
  /** 要約（短い日記は1行、長い日記は出てきた話題を全部。長さは内容しだい：2026-12-22〜） */
  s: string;
  /** 出てくる人（日記の呼び方のまま） */
  p: string[];
  /** 気持ち（一言） */
  t: string;
  /** 初めての出来事（なければ空） */
  f?: string;
  /** ハイライト（いちばん残したい一言） */
  h?: string;
  /** あとで探す手がかりの言葉（場所・店・出来事・物など。2026-12-22〜） */
  k?: string[];
  /** 要約の作り方の版（2 = 長さを内容に合わせる版） */
  v?: number;
  /** 本文のハッシュ（変わったら作り直す） */
  x: string;
}

/** 今の要約の作り方の版。長い日記でこれより前の版の要約は作り直す */
export const INDEX_VERSION = 2;
/** 本文をどこまで読ませるか（声で入れた長い日記も全部読む） */
const READ_MAX = 8000;
/** この長さ以上の日記は、前の版（40字まで）の要約だと話題が漏れるので作り直す */
const LONG_ENTRY = 150;
/** この長さまでの短い日記は、AIを呼ばずに本文をそのまま要約として使う（要約するほどの長さがない） */
export const SHORT_ENTRY = 60;

/** 短い日記の要約（本文そのまま。AIは呼ばない） */
export const localIndexItem = (e: DiaryEntry): DiaryIndexItem => ({ d: e.date, s: e.text.replace(/\s+/g, " ").trim(), p: [], t: "", x: hashText(e.text), v: INDEX_VERSION });

export type DiaryIndex = Record<string, DiaryIndexItem>;

/** 本文のハッシュ（短い文字列。同じ本文なら同じ） */
export const hashText = (text: string): string => {
  let h = 5381;
  const s = text.trim();
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + s.length.toString(36);
};

/** 要約が要る（まだない・本文が変わった・長い日記で前の版の要約）か。短すぎる日記は作らない */
export const needsIndex = (e: DiaryEntry, idx: DiaryIndex): boolean => {
  const len = e.text.trim().length;
  if (len < 8) return false;
  const it = idx[e.id];
  if (!it || it.x !== hashText(e.text)) return true;
  return len >= LONG_ENTRY && (it.v ?? 1) < INDEX_VERSION;
};

const s = (v: unknown, max = 120): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

export const normalizeIndexItem = (raw: unknown): DiaryIndexItem | null => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = s(r.d, 10);
  const sum = s(r.s, 800);
  const x = s(r.x, 20);
  if (!d || !sum || !x) return null;
  const k = Array.isArray(r.k) ? r.k.map((v) => s(v, 20)).filter((v): v is string => !!v).slice(0, 20) : [];
  return {
    d,
    s: sum,
    p: Array.isArray(r.p) ? r.p.map((v) => s(v, 20)).filter((v): v is string => !!v).slice(0, 12) : [],
    t: s(r.t, 20) ?? "",
    f: s(r.f),
    h: s(r.h),
    ...(k.length ? { k } : {}),
    ...(typeof r.v === "number" ? { v: r.v } : {}),
    x,
  };
};

/** まとめて作るときの区切り（1回に送る量） */
export const chunkEntries = (entries: DiaryEntry[], maxChars = 12000, maxCount = 40): DiaryEntry[][] => {
  const out: DiaryEntry[][] = [];
  let cur: DiaryEntry[] = [];
  let chars = 0;
  for (const e of entries) {
    const n = Math.min(e.text.length, READ_MAX);
    if (cur.length > 0 && (chars + n > maxChars || cur.length >= maxCount)) {
      out.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(e);
    chars += n;
  }
  if (cur.length) out.push(cur);
  return out;
};

/** 費用の目安（円）。軽いモデルの料金（aiPrice.ts）で */
export const estimateIndexYen = (list: DiaryEntry[]): { count: number; yen: number } => {
  const entries = list.filter((e) => e.text.trim().length > SHORT_ENTRY); // 短い日記はAIを呼ばないので0円
  const chars = entries.reduce((n, e) => n + Math.min(e.text.length, READ_MAX), 0);
  const inTok = chars * 0.9 + Math.ceil(entries.length / 40) * 450;
  // 要約は長い日記ほど長い（本文のおよそ1/5ほど＋人・言葉）
  const outTok = entries.reduce((n, e) => n + 70 + Math.min(e.text.length, READ_MAX) * 0.2, 0);
  return { count: list.length, yen: entries.length ? Math.max(1, Math.round(yenOf(USUAL_MODEL.lite, { input: inTok, output: outTok }, ""))) : 0 };
};

const PROMPT =
  "下は一人の人の日記。1件ずつ、本人があとで探しやすいように短くまとめて。\n" +
  "s：要約。短い日記は1行でいい。長い日記は、出てきた話題・出来事・会った人のことを一つも落とさずに「。」で区切って並べる（あとでどの話題で探しても、この日が見つかるように）。字数は内容に合わせて決めていい。" +
  "p：出てくる人（日記の呼び方のまま、自分は入れない）、t：気持ちを一言（うれしい・疲れた など）、" +
  "f：初めての出来事があればその内容（初めて〜した、など。なければ空文字）、h：いちばん残したい一言（20字まで）、" +
  "k：あとで探す手がかりになる言葉（場所・店・行事・物・作品・仕事の言葉など、人の名前以外。15個まで）。\n" +
  "体調や病気を推測で足さない。書いてあることだけ。\n" +
  'JSONだけで返す：{"items":[{"id":"","s":"","p":[],"t":"","f":"","h":"","k":[]}]}\n\n日記：\n';

/** 日記をまとめて要約する（1回呼ぶ） */
export const indexEntries = async (ask: Ask, all: DiaryEntry[], opts: { liteOnly?: boolean } = {}): Promise<DiaryIndex> => {
  // 短い日記は本文をそのまま使う（AIを呼ばない）
  const short: DiaryIndex = {};
  for (const e of all) if (e.text.trim().length <= SHORT_ENTRY) short[e.id] = localIndexItem(e);
  const entries = all.filter((e) => !short[e.id]);
  if (entries.length === 0) return short;
  const text = entries.map((e) => `id=${e.id} [${e.date}] ${e.text.replace(/\s+/g, " ").trim().slice(0, READ_MAX)}`).join("\n");
  const raw = await ask([{ text: PROMPT + text }], { json: true, model: "lite", liteOnly: opts.liteOnly });
  type Res = { items?: Array<Record<string, unknown>> };
  let res: Res | null = null;
  try {
    res = JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "")) as Res;
  } catch {
    res = null;
  }
  const byId = new Map(entries.map((e) => [e.id, e]));
  const out: DiaryIndex = { ...short };
  for (const it of res?.items ?? []) {
    const id = typeof it.id === "string" ? it.id.replace(/^id=/, "") : "";
    const e = byId.get(id);
    if (!e) continue;
    const item = normalizeIndexItem({ ...it, d: e.date, x: hashText(e.text), v: INDEX_VERSION });
    if (item) out[id] = item;
  }
  return out;
};

/** 要約の1行（日記に聞くとき・分析に渡す） */
export const indexLine = (i: DiaryIndexItem, extra?: string): string =>
  `[${i.d}] ${i.s}${i.p.length ? `｜人:${i.p.join("・")}` : ""}${i.t ? `｜${i.t}` : ""}${i.f ? `｜初:${i.f}` : ""}${i.h ? `｜${i.h}` : ""}${i.k?.length ? `｜語:${i.k.join("・")}` : ""}${extra ? `｜${extra}` : ""}`;

/** 日記の何割に要約があるか */
export const indexCoverage = (entries: DiaryEntry[], idx: DiaryIndex): number => {
  const target = entries.filter((e) => e.text.trim().length >= 8);
  if (target.length === 0) return 0;
  return target.filter((e) => idx[e.id]).length / target.length;
};
