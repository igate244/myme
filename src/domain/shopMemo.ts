// src/domain/shopMemo.ts — 買い物メモ（2026-12-26 本人「Todoに買い物メモ枠を足してトップから見れるように。そこは単一枠でいい」）
//
// 1つの枠に自由に書くだけ。品物ごとに分けたり、済みの丸を付けたりはしない。
//   * 書いた行を消したときは、消す前の中身を1つ残しておく（全部消しても戻せる）
//   * 書いている間にほかの端末で足された行は、消さずに下へつなぐ
export interface ShopMemo {
  text: string;
  updatedAt: number;
  /** 消す前の中身 */
  before?: { text: string; at: number };
}
export const NO_MEMO: ShopMemo = { text: "", updatedAt: 0 };

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
export const normalizeShopMemo = (raw: unknown): ShopMemo => {
  const r = (raw && typeof raw === "object" ? raw : {}) as { text?: unknown; updatedAt?: unknown; before?: { text?: unknown; at?: unknown } | null };
  const memo: ShopMemo = { text: typeof r.text === "string" ? r.text : "", updatedAt: num(r.updatedAt) };
  if (r.before && typeof r.before.text === "string" && r.before.text.trim() !== "") memo.before = { text: r.before.text, at: num(r.before.at) };
  return memo;
};

const linesOf = (text: string): string[] => text.split("\n").map((l) => l.trim()).filter(Boolean);

/** base から mine に書きかえた。その間に theirs になっていたら、ほかで足された行を下につなぐ */
export const joinMemo = (base: string, mine: string, theirs: string): string => {
  if (theirs === base || theirs === mine) return mine;
  if (mine === base) return theirs;
  const known = new Set([...linesOf(base), ...linesOf(mine)]);
  const added = linesOf(theirs).filter((l) => !known.has(l));
  return added.length === 0 ? mine : [mine.replace(/\s+$/, ""), ...added].filter(Boolean).join("\n");
};

/** 前からあった言葉が無くなったか（足しただけなら false） */
const lost = (from: string, to: string): boolean => linesOf(from).some((l) => !to.includes(l));

/**
 * 「消す前」として残す中身を、書くたびに選び直す。何も消えていない間は、いちばん多く書けているものへ進める。
 * 書き直したあとにまとめて消したとき（8文字より多く）は、その直前のもの。1文字ずつ消していく途中のものは選ばない
 */
export const fullest = (start: string, prev: string, value: string): string =>
  !lost(start, value) ? value : prev.length - value.length > 8 && lost(prev, start) ? prev : start;

/**
 * 書いた分を今の記録に入れる。
 * start：消す前として残す中身（fullest で選んだもの）。言い直しただけのときは残さない
 */
export const writeMemo = (now: ShopMemo, start: string, base: string, mine: string, at: number): ShopMemo => {
  const text = joinMemo(base, mine, now.text);
  if (text === now.text) return now;
  const next: ShopMemo = { text, updatedAt: at };
  const before = lost(start, text) && text.length < start.length ? { text: start, at } : now.before;
  if (before && before.text !== text) next.before = before;
  return next;
};

/** 戻せるもの（消す前の中身に、いま無い行がある） */
export const undoable = (memo: ShopMemo, text: string): ShopMemo["before"] => (memo.before && lost(memo.before.text, text) ? memo.before : undefined);
/** 消す前に戻す。いま書いてある行は、下に残す */
export const undoMemo = (before: string, text: string): string => joinMemo("", before, text);
