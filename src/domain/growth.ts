// src/domain/growth.ts — 子どもの成長（文の記録と、絵・工作・作文の写真を1本のタイムラインに。2026-12-29 本人の希望）
//
// 家族用のアプリでも同じものを使うので、ここと components/growth には MYME の日記・お金などを持ちこまない。
//   * 並びは「あった・作った」時期の新しい順（入れた順ではない）。昔の作品をまとめて入れても、最近のことは下に流れない
//   * 区切りは年度（4/1〜3/31）。日付の分からない作品は、その年度のいちばん下に「年中のころ」として出す
//   * 同じ子の同じ日の作品は1枚のカードにまとめる
import type { GrowthLog } from "./models";
import { parseLocalDate, UNKNOWN_BIRTH_YEAR } from "../utils/dateUtils";

export type WorkKind = "art" | "craft" | "writing";
export const WORK_KINDS: Array<{ id: WorkKind; label: string }> = [
  { id: "art", label: "絵" },
  { id: "craft", label: "工作" },
  { id: "writing", label: "作文" },
];
const isKind = (k: unknown): k is WorkKind => WORK_KINDS.some((x) => x.id === k);

/** 作品の種類。絵日記は「絵」と「作文」のように、いくつでも付けられる（2026-12-29 本人） */
export const kindsOf = (w: Pick<Work, "kind" | "kinds">): WorkKind[] => w.kinds ?? [w.kind];
/** 「絵・作文」 */
export const kindsLabel = (list: WorkKind[]): string => WORK_KINDS.filter((k) => list.includes(k.id)).map((k) => k.label).join("・");
/** 種類を記録に入れる形。1つだけなら前からの形（kind だけ）のまま */
export const kindFields = (list: WorkKind[]): Pick<Work, "kind" | "kinds"> => {
  const kinds = WORK_KINDS.filter((k) => list.includes(k.id)).map((k) => k.id);
  return { kind: kinds[0] ?? "art", ...(kinds.length > 1 ? { kinds } : {}) };
};

export interface WorkPhoto {
  /** ドライブの「大きい写真の id|一覧用の id」。まだ上がっていないものは「pending:控えの id」 */
  ref: string;
  w: number;
  h: number;
  /** この端末では開けなかった形（HEIC など。大きい写真はドライブで開く）か、動画（video/…。小さいほうは最初の1コマ） */
  type?: string;
  /** もうドライブにあった動画を、リンクで載せたもの。動画そのものは本人が置いた所のまま（MYME は動かさない・消さない） */
  linked?: true;
}

/** 写真と並べて付けた動画か（2026-12-30 本人「動画も載せれるようにしよう！」） */
export const isMovie = (p: Pick<WorkPhoto, "type"> | undefined): boolean => p?.type?.startsWith("video/") === true;
/** 動画1本の大きさの限り。ふつうの画質（1080p）で4〜8分くらい（functions/family.js の MAX_VIDEO と同じ） */
export const MAX_VIDEO = 500 * 1024 * 1024;

/** 作品1点（表と裏・何枚も続く作文は、写真が2枚以上） */
export interface Work {
  id: string;
  childId: string;
  /** 作った日（YYYY-MM-DD）。分からなければ無くて、nendo だけ */
  date?: string;
  /** 日付が分からないときの年度 */
  nendo?: number;
  kind: WorkKind;
  /** 2つ以上のときだけ（kind はその1つ目） */
  kinds?: WorkKind[];
  photos: WorkPhoto[];
  /** 子どもの言葉・ひとこと */
  note?: string;
  createdAt: number;
  /** 入れた人（家族が入れたとき。無ければ本人） */
  by?: string;
  byName?: string;
  /** 写真の付いた文の記録を、作品と同じ画面で見せる時だけ（logWork）。保存はしない */
  log?: GrowthLog;
}

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && parseLocalDate(v) !== null;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v : undefined);
const size = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 1);

/** 写真の並び。読めない1枚だけを外す */
export const normalizePhotos = (raw: unknown): WorkPhoto[] =>
  (Array.isArray(raw) ? raw : []).flatMap((p): WorkPhoto[] => (isObj(p) && typeof p.ref === "string" && p.ref ? [{ ref: p.ref, w: size(p.w), h: size(p.h), ...(text(p.type) ? { type: p.type as string } : {}), ...(p.linked === true ? { linked: true as const } : {}) }] : []));

/** 読めない1件だけを外す（id の無いもの）。種類や大きさが読めなくても、写真は出す */
export const normalizeWork = (raw: unknown): Work | null => {
  if (!isObj(raw) || typeof raw.id !== "string" || !raw.id) return null;
  const date = isDay(raw.date) ? raw.date : undefined;
  const nendo = typeof raw.nendo === "number" && Number.isInteger(raw.nendo) ? raw.nendo : undefined;
  const note = text(raw.note);
  const by = text(raw.by);
  const byName = text(raw.byName);
  return {
    id: raw.id,
    childId: typeof raw.childId === "string" ? raw.childId : "",
    ...(date ? { date } : nendo !== undefined ? { nendo } : {}),
    ...kindFields([...(isKind(raw.kind) ? [raw.kind] : []), ...(Array.isArray(raw.kinds) ? raw.kinds.filter(isKind) : [])]),
    photos: normalizePhotos(raw.photos),
    ...(note ? { note } : {}),
    createdAt: typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt) ? raw.createdAt : 0,
    ...(by ? { by } : {}),
    ...(byName ? { byName } : {}),
  };
};

/* ------------------------------------------------------------ 写真の付いた文の記録（2026-12-30 本人「ピアノ発表会！＋写真のように」） */

/** 作品と同じ画面で見せる時の id。ひとことの宛て先と、家族用のアプリの写真の番号にも使う（functions/family.js と同じ） */
export const LOG_ID = "log-";
export const logWorkId = (id: string): string => `${LOG_ID}${id}`;
export const photosOf = (g: GrowthLog): WorkPhoto[] => g.photos ?? [];
/** 1行目が題、続きがくわしく */
export const logText = (g: GrowthLog): { title: string; more: string } => {
  const [title, ...rest] = g.content.trim().split("\n");
  return { title, more: rest.join("\n").trim() };
};
/** 写真の付いた記録を、作品と同じ画面（大きく見る・写真のページ）で見せる形に */
export const logWork = (g: GrowthLog): Work => ({ id: logWorkId(g.id), childId: g.childId, ...(isDay(g.date) ? { date: g.date } : {}), kind: "art", photos: photosOf(g), createdAt: g.createdAt, log: g });
const withPhotos = (logs: GrowthLog[]): GrowthLog[] => logs.filter((g) => photosOf(g).length > 0);

/* ------------------------------------------------------------ 年度と学年 */

/** その日の年度（4/1〜翌3/31）。読めない日付は null */
export const nendoOf = (date?: string): number | null => {
  const d = parseLocalDate(date);
  return d ? d.getFullYear() - (d.getMonth() < 3 ? 1 : 0) : null;
};

const GRADES = ["年少", "年中", "年長", "小1", "小2", "小3", "小4", "小5", "小6", "中1", "中2", "中3", "高1", "高2", "高3"];

/** その年度の学年。4/2〜翌4/1 生まれが同じ学年。生まれる前と、生まれ年が分からないときは null */
export const gradeOf = (birthDate: string | undefined, nendo: number): string | null => {
  const b = parseLocalDate(birthDate);
  if (!b || b.getFullYear() === UNKNOWN_BIRTH_YEAR) return null;
  // 生まれた学年の年度（4/1 生まれは前の学年に入る）
  const cohort = b.getFullYear() - (b.getMonth() < 3 || (b.getMonth() === 3 && b.getDate() === 1) ? 1 : 0);
  if (nendo < (nendoOf(birthDate) ?? cohort)) return null;
  const age = nendo - cohort - 1;
  if (age < 0) return "生まれた年";
  return age < 3 ? `${age}歳児` : (GRADES[age - 3] ?? `${age}歳になった年度`);
};

/** 選べる学年（新しい順）。誕生日が分からない子は、この20年の年度だけ */
export const gradeChoices = (birthDate: string | undefined, today: string): Array<{ nendo: number; label: string }> => {
  const now = nendoOf(today) ?? new Date().getFullYear();
  const b = parseLocalDate(birthDate);
  const known = b !== null && b.getFullYear() !== UNKNOWN_BIRTH_YEAR;
  const from = known ? (nendoOf(birthDate) as number) : now - 19;
  const out: Array<{ nendo: number; label: string }> = [];
  for (let n = now; n >= from; n--) out.push({ nendo: n, label: gradeOf(birthDate, n) ?? `${n}年度` });
  return out;
};

export const workNendo = (w: Work): number | null => nendoOf(w.date) ?? w.nendo ?? null;

/* ------------------------------------------------------------ タイムライン */

export interface Child {
  id: string;
  name: string;
  birthDate?: string;
}

export type GrowthEntry =
  | { type: "log"; key: string; childId: string; date: string; at: number; log: GrowthLog }
  | { type: "works"; key: string; childId: string; date?: string; nendo: number | null; at: number; works: Work[] }
  | { type: "birth"; key: string; childId: string; date: string; at: number };

export interface GrowthGroup {
  /** null は、日付も年度も分からないもの */
  nendo: number | null;
  entries: GrowthEntry[];
}

/** 絞りこみ：作品の種類か、文の記録の印 */
export type GrowthFilter = { child: string | null; tag: string | null; nendo: number | null };
export const NO_FILTER: GrowthFilter = { child: null, tag: null, nendo: null };

export const filterWorks = (works: Work[], f: GrowthFilter): Work[] =>
  works.filter((w) => (f.child === null || w.childId === f.child) && (f.tag === null || (kindsOf(w) as string[]).includes(f.tag)) && (f.nendo === null || workNendo(w) === f.nendo));

export const filterLogs = (logs: GrowthLog[], f: GrowthFilter): GrowthLog[] =>
  logs.filter((g) => (f.child === null || g.childId === f.child) && (f.tag === null || (!isKind(f.tag) && (g.tags as string[]).includes(f.tag))) && (f.nendo === null || nendoOf(g.date) === f.nendo));

const entryNendo = (e: GrowthEntry): number | null => (e.type === "works" ? e.nendo : nendoOf(e.date));

/** 新しい順。日付の分からないものは、その年度のいちばん下 */
const compare = (a: GrowthEntry, b: GrowthEntry): number => (b.date ?? "").localeCompare(a.date ?? "") || b.at - a.at || a.key.localeCompare(b.key);

export const buildGrowth = (logs: GrowthLog[], works: Work[], children: Child[], f: GrowthFilter = NO_FILTER): GrowthGroup[] => {
  const entries: GrowthEntry[] = filterLogs(logs, f).map((log) => ({ type: "log", key: `log-${log.id}`, childId: log.childId, date: log.date, at: log.createdAt, log }));

  const bundles = new Map<string, Work[]>();
  for (const w of filterWorks(works, f)) {
    const key = `works-${w.childId}-${w.date ?? `n${w.nendo ?? ""}`}`;
    bundles.set(key, [...(bundles.get(key) ?? []), w]);
  }
  for (const [key, list] of bundles) {
    const first = list[0];
    // まとめて入れたときは選んだ順のまま（入れた時刻は1点ずつ少しずつ後ろになっている）
    const sorted = [...list].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    entries.push({ type: "works", key, childId: first.childId, ...(first.date ? { date: first.date } : {}), nendo: workNendo(first), at: Math.max(...list.map((w) => w.createdAt)), works: sorted });
  }

  if (f.tag === null) {
    for (const c of children) {
      const b = parseLocalDate(c.birthDate);
      if (!b || b.getFullYear() === UNKNOWN_BIRTH_YEAR || (f.child !== null && f.child !== c.id)) continue;
      const date = (c.birthDate as string).slice(0, 10);
      if (f.nendo === null || nendoOf(date) === f.nendo) entries.push({ type: "birth", key: `birth-${c.id}`, childId: c.id, date, at: 0 });
    }
  }

  const groups = new Map<number | null, GrowthEntry[]>();
  for (const e of entries) {
    const n = entryNendo(e);
    groups.set(n, [...(groups.get(n) ?? []), e]);
  }
  return [...groups]
    .sort(([a], [b]) => (b ?? -Infinity) - (a ?? -Infinity))
    .map(([nendo, list]) => ({ nendo, entries: list.sort(compare) }));
};

/** 写真だけのページ：年度ごとに、タイムラインと同じ順で1点ずつ。写真の付いた文の記録も入る */
export const photoGroups = (works: Work[], logs: GrowthLog[], f: GrowthFilter = NO_FILTER): Array<{ nendo: number | null; works: Work[] }> =>
  buildGrowth([], [...filterWorks(works.filter((w) => w.photos.length > 0), f), ...filterLogs(withPhotos(logs), f).map(logWork)], []).map((g) => ({ nendo: g.nendo, works: g.entries.flatMap((e) => (e.type === "works" ? e.works : [])) }));

/** 記録のある年度（新しい順） */
export const nendosOf = (logs: GrowthLog[], works: Work[]): number[] =>
  [...new Set([...logs.map((g) => nendoOf(g.date)), ...works.map(workNendo)])].filter((n): n is number => n !== null).sort((a, b) => b - a);

/* ------------------------------------------------------------ 写真を切らずに敷きつめる */

export interface Tile {
  /** 元の並びの何番目か */
  index: number;
  width: number;
}
export interface TileRow {
  height: number;
  tiles: Tile[];
}

/** 段ごとに高さをそろえて、横幅ぴったりに並べる。最後の段は、のばさずそのままの高さ */
export const justify = (ratios: number[], width: number, target: number, gap: number): TileRow[] => {
  // とても細長い写真で段がくずれないように、縦横の比は 1:3〜3:1 まで
  const rs = ratios.map((r) => Math.min(3, Math.max(1 / 3, Number.isFinite(r) && r > 0 ? r : 1)));
  const rows: TileRow[] = [];
  let row: number[] = [];
  const heightOf = (list: number[]): number => (width - gap * (list.length - 1)) / list.reduce((n, i) => n + rs[i], 0);
  const push = (list: number[], height: number): void => void rows.push({ height, tiles: list.map((i) => ({ index: i, width: rs[i] * height })) });
  for (let i = 0; i < rs.length; i++) {
    const next = [...row, i];
    if (heightOf(next) > target) {
      row = next;
      continue;
    }
    // 1枚足して低くなりすぎるなら、足す前の段で切る（近いほうの高さを選ぶ）
    if (row.length > 0 && target - heightOf(next) > heightOf(row) - target) {
      push(row, heightOf(row));
      row = [i];
      if (heightOf(row) <= target) {
        push(row, heightOf(row));
        row = [];
      }
    } else {
      push(next, heightOf(next));
      row = [];
    }
  }
  if (row.length > 0) push(row, Math.min(target, heightOf(row)));
  return rows;
};
