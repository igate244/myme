// src/domain/growthShare.ts — 子どもの成長を、家族と共有する相手の一覧と、作品へのひとこと（2026-12-29、本人「こっちが決めた人しか入れないように」）
//
// 一覧は settings/growthShare に置く。家族用アプリの入口（functions/family.js）が毎回ここを見て、いない人には何も渡さない。
// 外した人は消さずに removedAt を付ける（また足した時に、前に入れたものが「自分の」になるように）。
// メールアドレスが入っているので、書き出しのバックアップと「AIに聞く」には入れない。

export interface SharePerson {
  id: string;
  name: string;
  /** Google のメールアドレス */
  email: string;
  addedAt: number;
  removedAt?: number;
}
export interface GrowthShare {
  /** 家族のアプリに出る、本人の呼び名 */
  me: string;
  people: SharePerson[];
  /** 家族の写真を置くフォルダ（ドライブ） */
  folderId?: string;
}
export const NO_SHARE: GrowthShare = { me: "", people: [] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const time = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export const normalizeGrowthShare = (raw: unknown): GrowthShare => {
  if (!isObj(raw)) return NO_SHARE;
  const people = (Array.isArray(raw.people) ? raw.people : []).flatMap((p): SharePerson[] =>
    isObj(p) && text(p.id) && text(p.email) ? [{ id: text(p.id), name: text(p.name) || "家族", email: text(p.email), addedAt: time(p.addedAt), ...(time(p.removedAt) ? { removedAt: time(p.removedAt) } : {}) }] : [],
  );
  return { me: text(raw.me), people, ...(text(raw.folderId) ? { folderId: text(raw.folderId) } : {}) };
};

/** 同じ人の書き方のゆれをそろえる（functions/family.js の mailKey と同じ。tests/growthShare.test.ts でくらべる） */
export const mailKey = (mail: string): string => {
  const m = mail.trim().toLowerCase();
  const at = m.lastIndexOf("@");
  if (at < 1) return "";
  const host = m.slice(at + 1) === "googlemail.com" ? "gmail.com" : m.slice(at + 1);
  const name = m.slice(0, at);
  return `${host === "gmail.com" ? name.replace(/\./g, "") : name}@${host}`;
};

export const sharedWith = (s: GrowthShare): SharePerson[] => s.people.filter((p) => !p.removedAt);

/** 足せないときの理由。足せるなら null */
export const mailProblem = (s: GrowthShare, email: string, mine: string | null): string | null => {
  const e = email.trim();
  if (!/^[\x21-\x7e]+@[\w-]+(\.[\w-]+)+$/.test(e) || e.split("@").length !== 2) return "メールアドレスの形になっていないみたい";
  if (mine && mailKey(mine) === mailKey(e)) return "これは自分のアドレスだよ";
  if (sharedWith(s).some((p) => mailKey(p.email) === mailKey(e))) return "この人は、もう共有しているよ";
  return null;
};

export const addPerson = (s: GrowthShare, p: { id: string; name: string; email: string; now: number }): GrowthShare => {
  const old = s.people.find((x) => mailKey(x.email) === mailKey(p.email));
  if (old && !old.removedAt) return s;
  const person: SharePerson = { id: old?.id ?? p.id, name: p.name.trim() || "家族", email: p.email.trim(), addedAt: p.now };
  return { ...s, people: [...s.people.filter((x) => x !== old), person] };
};
export const removePerson = (s: GrowthShare, id: string, now: number): GrowthShare => ({ ...s, people: s.people.map((p) => (p.id === id && !p.removedAt ? { ...p, removedAt: now } : p)) });

/** ドライブで開く動画1本を、だれが見られるようにしてあるか（videoLooks。id はドライブのファイルの id） */
export interface VideoLook {
  /** 家族の id → MYME が付けた許しの id。もとから見られた人は "own"（MYME は外さない） */
  people: Record<string, string>;
  /** 本人では許しを付けられない（持ち主がほかの人の動画など） */
  shut?: true;
}
export const normalizeVideoLook = (raw: unknown): VideoLook => ({
  people: isObj(raw) && isObj(raw.people) ? Object.fromEntries(Object.entries(raw.people).filter((x): x is [string, string] => text(x[1]) !== "")) : {},
  ...(isObj(raw) && raw.shut === true ? { shut: true as const } : {}),
});

/** 最後に開いた時刻（家族用アプリの入口が書く）。人の id → 時刻 */
export const normalizeSeen = (raw: unknown): Record<string, number> => (isObj(raw) ? Object.fromEntries(Object.entries(raw).filter((x): x is [string, number] => time(x[1]) > 0)) : {});

/** 作品へのひとこと1つ */
export interface WorkWord {
  id: string;
  workId: string;
  text: string;
  createdAt: number;
  /** 書いた家族の id。無ければ本人 */
  by?: string;
  byName: string;
}
export const normalizeWorkWord = (raw: unknown): WorkWord | null =>
  isObj(raw) && text(raw.id) && text(raw.workId) && text(raw.text)
    ? { id: text(raw.id), workId: text(raw.workId), text: text(raw.text), createdAt: time(raw.createdAt), ...(text(raw.by) ? { by: text(raw.by) } : {}), byName: text(raw.byName) || (text(raw.by) ? "家族" : "自分") }
    : null;
