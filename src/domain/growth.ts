// src/domain/growth.ts — 子どもの成長（文の記録と、絵・工作・作文の写真を1本のタイムラインに。2026-12-29 本人の希望）
//
// 家族用のアプリでも同じものを使うので、ここと components/growth には MYME の日記・お金などを持ちこまない。
//   * 並びは「あった・作った」時期の新しい順（入れた順ではない）。昔の作品をまとめて入れても、最近のことは下に流れない
//   * 区切りは年度（4/1〜3/31）。日付の分からない作品は、その年度のいちばん下に「年中のころ」として出す
//   * 同じ子の同じ日の作品は1枚のカードにまとめる（2人以上の作品は、顔ぶれが同じもの同士）
import type { GrowthLog } from "./models";
import { parseLocalDate, UNKNOWN_BIRTH_YEAR } from "../utils/dateUtils";

export type WorkKind = "art" | "craft" | "writing";
export const WORK_KINDS: Array<{ id: WorkKind; label: string }> = [
  { id: "art", label: "絵" },
  { id: "craft", label: "工作" },
  { id: "writing", label: "作文" },
];
const isKind = (k: unknown): k is WorkKind => WORK_KINDS.some((x) => x.id === k);

/** 入れる画面で選べる印。作品の種類と、文の記録の印を1つの並びに（2026-12-30 本人「この選択肢不要になったじゃん」） */
export const MARKS: Array<{ id: string; label: string }> = [...WORK_KINDS, { id: "dialogue", label: "言動" }, { id: "skill", label: "能力" }, { id: "event", label: "行事" }, { id: "daily", label: "日常" }];
/** 前からの記録にだけある印。新しくは付けないけれど、読めて直せる */
const OTHER = { id: "other", label: "その他" };
export const markLabel = (id: string): string => [...MARKS, OTHER].find((m) => m.id === id)?.label ?? id;
/** 決まった順にして、同じものは1つに */
const inOrder = (list: string[]): string[] => {
  const known = [...MARKS, OTHER].map((m) => m.id).filter((id) => list.includes(id));
  return [...known, ...new Set(list.filter((id) => !known.includes(id)))];
};
/** 「絵・作文」 */
export const kindsLabel = (list: string[]): string => inOrder(list).map(markLabel).join("・");
/** 作品に付いている印。絵日記は「絵」と「作文」のように、いくつでも付けられる（2026-12-29 本人） */
export const kindsOf = (w: Pick<Work, "kind" | "kinds" | "marks">): string[] => w.marks ?? w.kinds ?? [w.kind];
/** 印を作品に入れる形。種類が1つだけなら前からの形（kind だけ）のまま。作品の種類でない印があるか、1つも無いときは marks にも残す */
export const kindFields = (list: string[]): Pick<Work, "kind" | "kinds" | "marks"> => {
  const kinds = WORK_KINDS.filter((k) => list.includes(k.id)).map((k) => k.id);
  return { kind: kinds[0] ?? "art", ...(kinds.length > 1 ? { kinds } : {}), ...(kinds.length === 0 || list.some((x) => !isKind(x)) ? { marks: inOrder(list) } : {}) };
};

/** だれの記録か。前からの childId だけの記録も、2人以上の記録も、必ずこれで読む（2026-12-30 本人「誰のが複数選択できなかった」）。
    childIds の1人目が childId とちがうのは、1人しか知らない前の版で直した記録なので、childId のほうを信じる */
export const kidsOf = (x: Whose): string[] => (Array.isArray(x.childIds) && x.childIds.length > 1 && x.childIds[0] === x.childId ? x.childIds : [x.childId]);
/** だれのかを記録に入れる形。1人なら前からの形（childId だけ）のまま。2人以上でも1人目は childId に残す（前の版でも、その子の記録として出る） */
export const kidFields = (ids: string[]): Whose => {
  const list = [...new Set(ids.filter(Boolean))];
  return { childId: list[0] ?? "", ...(list.length > 1 ? { childIds: list } : {}) };
};
const kidsIn = (raw: Record<string, unknown>): string[] => {
  const ids = Array.isArray(raw.childIds) ? raw.childIds.filter((x): x is string => typeof x === "string") : [];
  return kidsOf({ childId: typeof raw.childId === "string" ? raw.childId : "", childIds: ids });
};
/** 読んだ記録の「だれの」（models.ts の normalizeGrowthLog と同じ） */
export const readKids = (raw: Record<string, unknown>): Whose => kidFields(kidsIn(raw));
/** 押した子を足す・外す。並びはいつも子どもの一覧の順（一覧にいない子は後ろに残す） */
export const toggleKid = (ids: string[], id: string, order: string[]): string[] => {
  const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  return [...order.filter((x) => next.includes(x)), ...next.filter((x) => !order.includes(x))];
};

/** 作品として残すか、文の記録として残すか。文があって、絵・工作・作文だけの印ではないものは、文を大きく出す記録に */
export const isWorkEntry = (e: { photos: number; text: string; marks: string[] }): boolean => e.photos > 0 && (!e.text.trim() || (e.marks.length > 0 && e.marks.every(isKind)));

/** 言葉から、先に付けておく印（1つだけ）。端末の中の言葉合わせだけで、AI には送らない */
const HINTS: Array<[string, RegExp]> = [
  ["event", /発表会|運動会|演奏会|音楽会|お遊戯会|学芸会|遠足|入園|入学|卒園|卒業|進級|参観|始業式|終業式|誕生日|七五三|クリスマス|ハロウィン|節分|ひな祭り|お祭り|夏祭り|秋祭り|大会|試合|旅行/],
  ["dialogue", /「[^」]+」|『[^』]+』|と言った|って言った|と言って|って言って/],
  ["skill", /はじめて|初めて|できるように|できた|乗れた|歩いた|歩けた|書けた|読めた|弾けた|泳げた|跳べた|登れた/],
];
export const guessMark = (text: string): { id: string; word: string } | null => {
  for (const [id, re] of HINTS) {
    const word = re.exec(text)?.[0];
    if (word) return { id, word: Array.from(word).length > 8 ? "" : word };
  }
  return null;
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
  /** 入れた動画の音が、ブラウザでは鳴らない形（ビデオカメラのドルビーなど。domain/videoSound） */
  mute?: true;
  /** sukulog だけ：ドライブで開く動画の id。まだ見る許しが無ければ空。MYME の記録には残さない */
  drive?: string;
}

/** 写真と並べて付けた動画か（2026-12-30 本人「動画も載せれるようにしよう！」） */
export const isMovie = (p: Pick<WorkPhoto, "type"> | undefined): boolean => p?.type?.startsWith("video/") === true;
/** 押したらドライブで開く動画か：ドライブから付けたもの（2026-12-30 本人の選び）と、ブラウザで音の鳴らないもの */
export const opensInDrive = (p: WorkPhoto | undefined): boolean => p !== undefined && isMovie(p) && (p.linked === true || p.mute === true || p.drive !== undefined);
/** ドライブの再生画面 */
export const driveViewUrl = (id: string): string => `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;
/** 動画1本の大きさの限り。ふつうの画質（1080p）で4〜8分くらい（functions/family.js の MAX_VIDEO と同じ） */
export const MAX_VIDEO = 500 * 1024 * 1024;

/** だれのか。読むのは kidsOf、入れるのは kidFields だけ */
export interface Whose {
  /** 1人目 */
  childId: string;
  /** 2人以上のときだけ、その全員（1人目は childId と同じ） */
  childIds?: string[];
}

/** 作品1点（表と裏・何枚も続く作文は、写真が2枚以上） */
export interface Work extends Whose {
  id: string;
  /** 作った日（YYYY-MM-DD）。分からなければ無くて、nendo だけ */
  date?: string;
  /** 日付が分からないときの年度 */
  nendo?: number;
  kind: WorkKind;
  /** 2つ以上のときだけ（kind はその1つ目） */
  kinds?: WorkKind[];
  /** 絵・工作・作文でない印も付いているか、印が1つも無いときだけ、その全部（2026-12-30） */
  marks?: string[];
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
  (Array.isArray(raw) ? raw : []).flatMap((p): WorkPhoto[] => (isObj(p) && typeof p.ref === "string" && p.ref ? [{ ref: p.ref, w: size(p.w), h: size(p.h), ...(text(p.type) ? { type: p.type as string } : {}), ...(p.linked === true ? { linked: true as const } : {}), ...(p.mute === true ? { mute: true as const } : {}), ...(typeof p.drive === "string" ? { drive: p.drive } : {}) }] : []));

const marksIn = (raw: Record<string, unknown>): string[] => {
  if (Array.isArray(raw.marks)) return raw.marks.filter((x): x is string => typeof x === "string" && x !== "");
  const kinds = [...(isKind(raw.kind) ? [raw.kind] : []), ...(Array.isArray(raw.kinds) ? raw.kinds.filter(isKind) : [])];
  return kinds.length > 0 ? kinds : ["art"];
};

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
    ...readKids(raw),
    ...(date ? { date } : nendo !== undefined ? { nendo } : {}),
    ...kindFields(marksIn(raw)),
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
export const logWork = (g: GrowthLog): Work => ({ id: logWorkId(g.id), ...kidFields(kidsOf(g)), ...(isDay(g.date) ? { date: g.date } : g.nendo !== undefined ? { nendo: g.nendo } : {}), kind: "art", photos: photosOf(g), createdAt: g.createdAt, ...(g.byName ? { byName: g.byName } : {}), log: g });
/** 「ゆきが書いた」。本人の記録なら空 */
export const writtenBy = (g: Pick<GrowthLog, "byName">): string => (g.byName ? `${g.byName}が書いた` : "");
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

/** 何人かの記録で選べる年度（新しい順）。みんなが生まれたあとの年度だけで、学年を並べて「小2・年中」 */
export const gradeChoicesOf = (births: Array<string | undefined>, today: string): Array<{ nendo: number; label: string }> => {
  if (births.length < 2) return gradeChoices(births[0], today);
  const [first, ...rest] = births.map((b) => gradeChoices(b, today));
  return first.filter((g) => rest.every((l) => l.some((x) => x.nendo === g.nendo))).map(({ nendo }) => ({ nendo, label: [...new Set(births.map((b) => gradeOf(b, nendo)).filter(Boolean))].join("・") || `${nendo}年度` }));
};

export const workNendo = (w: Pick<Work, "date" | "nendo">): number | null => nendoOf(w.date) ?? w.nendo ?? null;
export const logNendo = (g: GrowthLog): number | null => nendoOf(g.date) ?? g.nendo ?? null;

/* ------------------------------------------------------------ タイムライン */

export interface Child {
  id: string;
  name: string;
  birthDate?: string;
}

export type GrowthEntry =
  | { type: "log"; key: string; kids: string[]; date: string; at: number; log: GrowthLog }
  | { type: "works"; key: string; kids: string[]; date?: string; nendo: number | null; at: number; works: Work[] }
  | { type: "birth"; key: string; kids: string[]; date: string; at: number };

export interface GrowthGroup {
  /** null は、日付も年度も分からないもの */
  nendo: number | null;
  entries: GrowthEntry[];
}

/** 絞りこみ：印 */
export type GrowthFilter = { child: string | null; tag: string | null; nendo: number | null };
export const NO_FILTER: GrowthFilter = { child: null, tag: null, nendo: null };

export const filterWorks = (works: Work[], f: GrowthFilter): Work[] =>
  works.filter((w) => (f.child === null || kidsOf(w).includes(f.child)) && (f.tag === null || kindsOf(w).includes(f.tag)) && (f.nendo === null || workNendo(w) === f.nendo));

export const filterLogs = (logs: GrowthLog[], f: GrowthFilter): GrowthLog[] =>
  logs.filter((g) => (f.child === null || kidsOf(g).includes(f.child)) && (f.tag === null || (g.tags as string[]).includes(f.tag)) && (f.nendo === null || logNendo(g) === f.nendo));

const entryNendo = (e: GrowthEntry): number | null => (e.type === "works" ? e.nendo : e.type === "log" ? logNendo(e.log) : nendoOf(e.date));

/** 新しい順。日付の分からないものは、その年度のいちばん下 */
const compare = (a: GrowthEntry, b: GrowthEntry): number => (b.date ?? "").localeCompare(a.date ?? "") || b.at - a.at || a.key.localeCompare(b.key);

export const buildGrowth = (logs: GrowthLog[], works: Work[], children: Child[], f: GrowthFilter = NO_FILTER): GrowthGroup[] => {
  const entries: GrowthEntry[] = filterLogs(logs, f).map((log) => ({ type: "log", key: `log-${log.id}`, kids: kidsOf(log), date: log.date, at: log.createdAt, log }));

  const bundles = new Map<string, Work[]>();
  for (const w of filterWorks(works, f)) {
    const key = `works-${[...kidsOf(w)].sort().join("+")}-${w.date ?? `n${w.nendo ?? ""}`}`;
    bundles.set(key, [...(bundles.get(key) ?? []), w]);
  }
  for (const [key, list] of bundles) {
    const first = list[0];
    // まとめて入れたときは選んだ順のまま（入れた時刻は1点ずつ少しずつ後ろになっている）
    const sorted = [...list].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    entries.push({ type: "works", key, kids: kidsOf(first), ...(first.date ? { date: first.date } : {}), nendo: workNendo(first), at: Math.max(...list.map((w) => w.createdAt)), works: sorted });
  }

  if (f.tag === null) {
    for (const c of children) {
      const b = parseLocalDate(c.birthDate);
      if (!b || b.getFullYear() === UNKNOWN_BIRTH_YEAR || (f.child !== null && f.child !== c.id)) continue;
      const date = (c.birthDate as string).slice(0, 10);
      if (f.nendo === null || nendoOf(date) === f.nendo) entries.push({ type: "birth", key: `birth-${c.id}`, kids: [c.id], date, at: 0 });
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
  [...new Set([...logs.map(logNendo), ...works.map(workNendo)])].filter((n): n is number => n !== null).sort((a, b) => b - a);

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
