// src/domain/pastGrowth.ts — 昔の日記から拾った話を、子どもの成長に入れる（2027-01-02 本人「一回きりで良いんだけど」）
//
// 拾った一覧は、ここ（公開の所）には無い。本人のドライブに置いたファイルを、本人が選んだ時だけ読む。
// 記録になるのは、本人が一覧を見て押した分だけ。元の日記は読むだけで、変えない。
//   * 1件ずつ決まった id（dg-日付-番号）で入れるので、もう一度押しても二重に入らない
//   * 入れた id を設定 pastGrowth に控えて、まとめて取り消せるように。あとで本人が消したものは、また出しても入れない
import { kidFields, kidsOf } from "./growth";
import { alreadyKept } from "./aiDiary";
import type { GrowthLog, GrowthTag } from "./models";

export const PAST_KIND = "mymePastGrowth";
/** ready：はじめから選んである／ask：だれのか・中身を本人に確かめたい／maybe：迷ったもの／timeline：年表にもあるもの */
export type PastGroup = "ready" | "ask" | "maybe" | "timeline";
const GROUPS: PastGroup[] = ["ready", "ask", "maybe", "timeline"];

export interface PastItem {
  id: string;
  date: string;
  kids: string[];
  tags: string[];
  group: PastGroup;
  /** 1行目が題、続きがくわしく（成長の記録と同じ） */
  content: string;
  /** 分けたわけ・確かめたいこと */
  why?: string;
}

/** 本人がここで変えたところ。変えていないものは無い */
export interface PastEdit {
  on?: boolean;
  kids?: string[];
  tags?: string[];
  content?: string;
  /** 一緒に残す、その日の日記の写真 */
  photos?: string[];
}

/** 設定 pastGrowth：入れた id と、終わりにしたか */
export interface PastState {
  put: string[];
  done: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const texts = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x !== ""))] : []);

export const normalizePastState = (raw: unknown): PastState => {
  const r = isObj(raw) ? raw : {};
  return { put: texts(r.put), done: r.done === true };
};

/** 選んだファイルを読む。違うファイルなら null。読めない1件だけは外す */
export const readPastFile = (text: string): PastItem[] | null => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(raw) || raw.kind !== PAST_KIND || !Array.isArray(raw.items)) return null;
  const seen = new Set<string>();
  return raw.items.flatMap((x): PastItem[] => {
    if (!isObj(x) || typeof x.id !== "string" || !/^dg-[\w-]+$/.test(x.id) || seen.has(x.id)) return [];
    if (typeof x.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x.date) || typeof x.title !== "string" || !x.title.trim()) return [];
    seen.add(x.id);
    const more = typeof x.text === "string" && x.text.trim() ? `\n${x.text.trim()}` : "";
    return [{ id: x.id, date: x.date, kids: texts(x.kids), tags: texts(x.tags), group: GROUPS.find((g) => g === x.group) ?? "maybe", content: x.title.trim() + more, ...(typeof x.why === "string" && x.why ? { why: x.why } : {}) }];
  });
};

export interface PastRow extends PastItem {
  on: boolean;
  /** 近い日に、もう似た記録がある */
  kept: boolean;
  photos: string[];
}

/** 一覧に出す形。もう入れたものは出さない */
export const pastRows = (items: PastItem[], edits: Record<string, PastEdit>, logs: GrowthLog[], state: PastState, childIds: string[]): PastRow[] => {
  const had = new Set([...state.put, ...logs.map((g) => g.id)]);
  const others = logs.filter((g) => !g.id.startsWith("dg-"));
  return items
    .filter((x) => !had.has(x.id))
    .map((x) => {
      const e = edits[x.id] ?? {};
      const kids = (e.kids ?? x.kids).filter((id) => childIds.includes(id));
      const content = e.content ?? x.content;
      const [title, ...rest] = x.content.split("\n");
      const kept = x.kids.length > 0 && alreadyKept({ ...kidFields(x.kids), title, detail: rest.join(" ") }, x.date, others);
      // だれのか決まっていないもの・文の無いものは、選べない
      const on = kids.length > 0 && content.trim() !== "" && (e.on ?? (x.group === "ready" && !kept));
      return { ...x, kids, content, tags: e.tags ?? x.tags, on, kept, photos: e.photos ?? [] };
    });
};

/** 成長の記録にする。同じ日のものも、一覧の順に並ぶように作った時刻をずらす */
export const pastLogs = (rows: PastRow[], now: number): GrowthLog[] =>
  rows.filter((r) => r.on).map((r, i) => ({ id: r.id, ...kidFields(r.kids), date: r.date, content: r.content.trim(), tags: r.tags as GrowthTag[], createdAt: now + i }));

/** だれのが何件か（「花子 12・太郎 8」） */
export const pastCounts = (rows: Array<Pick<PastRow, "kids">>, children: Array<{ id: string; name: string }>): string =>
  children.flatMap((c) => { const n = rows.filter((r) => kidsOf(kidFields(r.kids)).includes(c.id)).length; return n > 0 ? [`${c.name} ${n}`] : []; }).join("・");
