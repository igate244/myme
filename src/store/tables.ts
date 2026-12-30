// src/store/tables.ts — 記録の置き場所の名前（1か所にまとめる）
//
// クラウド：users/{uid}/{表の名前}/{id}。設定は users/{uid}/settings/{名前} に { value } で入れる。
// 端末だけに保存しているとき（localBackend）も、画面からは同じ名前・同じ形に見せる。
// 毎朝4時のサーバーのバックアップ（functions/）もこの形をそのまま読むので、名前と形は変えないこと。

export const TABLES = [
  "settings",
  "lifeLogs",
  "bucketList",
  "strategies",
  "companions",
  "experiments",
  "legacies",
  "counterItems",
  "counterLogs",
  "growthLogs",
  /** 子どもの作品（絵・工作・作文）。写真そのものはドライブで、ここには id だけ */
  "works",
  /** 作品へのひとこと（本人と家族） */
  "workWords",
  /** 家族が入れる写真のために、先に作ってある空のファイル（id がドライブのファイルの id。記録ではない） */
  "workSlots",
  /** ドライブで開く動画の、家族に付けた「見る」許しの控え（id がドライブのファイルの id。記録ではない） */
  "videoLooks",
  "familyMembers",
  "moodLogs",
  "favorites",
  /** 日記は月ごとに1文書（{ entries: DiaryEntry[] }、id は YYYY-MM） */
  "diaryMonths",
  /** 日記の要約。月ごとに1文書（{ items: { 日記の id: 要約 } }） */
  "diaryIndex",
  "readingLog",
  "selfAsk",
  /** その日の体調（id は YYYY-MM-DD）。読み書きは「からだ」（bodyRemote）が持つ。ここではバックアップのときだけ使う */
  "bodyRatings",
  /** 家計（マネーフォワード ME の明細）。月ごとに1文書（{ rows: MoneyRow[] }、id は YYYY-MM） */
  "moneyMonths",
] as const;

export type Table = (typeof TABLES)[number];
export type Doc = Record<string, unknown>;
export type Rows = ReadonlyMap<string, Doc>;

/** 今の中身から次の中身をつくる。null は「無い」「消す」。同じものを返したら何も書かない。何度呼ばれても同じ結果になるように書くこと */
export type Change = (current: Doc | null) => Doc | null;

export interface BatchOp {
  table: Table;
  id: string;
  /** null は消す */
  value: Doc | null;
}

/** 保存できる形にそろえる（undefined の項目は入れない） */
export const clean = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** 中身が同じか（項目の順番と undefined は気にしない） */
export const same = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  const x = a as Doc;
  const y = b as Doc;
  for (const k of Object.keys(x)) if (!same(x[k], y[k])) return false;
  for (const k of Object.keys(y)) if (y[k] !== undefined && x[k] === undefined) return false;
  return true;
};
