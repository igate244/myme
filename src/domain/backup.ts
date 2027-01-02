// src/domain/backup.ts — バックアップ（書き出し・読み取り・置き換え）
//
// 何をバックアップに入れるかは、下の一覧（TABLE_SECTIONS・SETTING_SECTIONS）だけで決まる。
// 新しい保存先を足したら、ここに1行足すこと（足し忘れると、戻したときにその記録だけ無くなる）。
//   入れないもの：APIキーとドライブのつながり（外に出したくない・入れ直せる）、
//                 日記の要約と写真の小さい絵（作り直せる）、からだの計測（中継アプリが入れたもの。毎朝4時の分には入る）、
//                 成長を共有している家族の一覧（メールアドレスを外に出さない。前の控えを戻した時に、外した人が戻ってこないように）
// 読めるバックアップは3種類：
//   1. MYME の書き出し（今の形・昔の形。項目が無いものは今の記録をそのまま残す）
//   2. 旧 MYME（宛先ごとの手紙など）
//   3. 毎朝4時のサーバーのバックアップ（functions/ が書く。保存先の形そのまま）
import { normalizeHomePhoto } from "./homePhoto";
import { normalizeShopMemo } from "./shopMemo";
import { normalizeSleepGoal } from "./sleepScore";
import { normalizeWork } from "./growth";
import { normalizeWorkWord } from "./growthShare";
import { normalizePastState } from "./pastGrowth";
import { normalizePhoneSkip } from "./appKind";
import { normalizeDayMarks, normalizeDayRatings } from "./dayRating";
import { normalizeDayGoals } from "./dayGoals";
import { normalizeSwitches, packSwitches } from "./switches";
import { newId } from "../utils/id";
import { clean, type BatchOp, type Doc, type Rows, type Table } from "../store/tables";
import { normalizeStyle } from "./aiDiary";
import { normalizeInputs } from "./dailyInput";
import { byMonth } from "./diary";
import type { DiaryEntry, LegacyItem } from "./models";
import {
  normalizeAnnualEvents, normalizeBucketItem, normalizeCompanion, normalizeCounterItem, normalizeCounterLog, normalizeCustomEmotions,
  normalizeDiaryEntry, normalizeExperiment, normalizeFamilyMember, normalizeFavoriteGenres, normalizeFavoriteInsights, normalizeFavoriteItem,
  normalizeGrowthLog, normalizeLegacyItem, normalizeLifeLog, normalizeMoodLog, normalizeStrategyItem, normalizeTodos, normalizeTruthFields,
  normalizeUserProfile, rawArray,
  type ExportedData,
} from "./models";
import { moneyByMonth, normalizeMoneyRow, normalizeStartYear, type MoneyRow } from "./money";
import { normalizeBalance } from "./moneyBalance";
import { normalizeAnchors } from "./moneyBank";
import { normalizeEvents, normalizeMarks, normalizeYears } from "./moneyInsight";
import { normalizeMonthPlan } from "./monthPlan";
import { normalizePeopleBook } from "./people";
import { normalizeReadBook } from "./readingLog";
import { normalizeSelfAskRecord } from "./selfAsk";
import { normalizeLikes } from "./likes";
import { normalizeSelfQA } from "./selfQA";

type Identified = { id: string | number };
const notNull = <T>(v: T | null | undefined): v is T => v !== null && v !== undefined;
const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);
const each =
  (read: (raw: unknown, uid: string, i: number) => Identified | null) =>
  (raw: unknown, uid: string): Identified[] =>
    rawArray(raw).map((r, i) => read(r, uid, i)).filter(notNull);
/** 持ち主を今ログインしている人にする（別のアカウントで作ったバックアップでも見えるように） */
const mine =
  <T extends Identified>(read: (raw: unknown, uid: string, i: number) => T) =>
  (raw: unknown, uid: string, i: number): Identified => ({ ...read(raw, uid, i), userId: uid }) as Identified;

interface TableSection {
  /** バックアップの項目名（変えないこと） */
  key: string;
  table: Exclude<Table, "settings">;
  label: string;
  /** 1件ずつの表 */
  read?: (raw: unknown, uid: string) => Identified[];
  /** 形が特別なもの：書き出す形 ⇔ 保存する形 */
  pack?: (rows: Rows) => unknown;
  unpack?: (raw: unknown) => Map<string, Doc> | null;
}

const readRating = (raw: unknown): Doc | null => {
  const r = isObj(raw) ? raw : {};
  const rating = Number(r.rating);
  return Number.isInteger(rating) && rating >= 1 && rating <= 5 ? r : null;
};

export const TABLE_SECTIONS: TableSection[] = [
  { key: "lifeLog", table: "lifeLogs", label: "年表", read: each(mine(normalizeLifeLog)) },
  { key: "bucketList", table: "bucketList", label: "やりたいこと", read: each(mine(normalizeBucketItem)) },
  { key: "strategies", table: "strategies", label: "真理図鑑・名言", read: each(mine(normalizeStrategyItem)) },
  { key: "companions", table: "companions", label: "人物名鑑（今は画面なし）", read: each(mine(normalizeCompanion)) },
  { key: "experiments", table: "experiments", label: "実験（今は画面なし）", read: each(mine(normalizeExperiment)) },
  { key: "legacies", table: "legacies", label: "手紙", read: (raw, uid) => flattenLegacies(raw, uid).map((r) => ({ ...r, userId: uid })) },
  { key: "counterItems", table: "counterItems", label: "カウンター（今は画面なし）", read: each(mine(normalizeCounterItem)) },
  { key: "counterLogs", table: "counterLogs", label: "カウンターの記録", read: each(normalizeCounterLog) },
  { key: "growthLogs", table: "growthLogs", label: "子どもの記録", read: each(normalizeGrowthLog) },
  { key: "works", table: "works", label: "子どもの作品", read: each(normalizeWork) }, // 写真そのものはドライブにある
  { key: "workWords", table: "workWords", label: "作品へのひとこと", read: each(normalizeWorkWord) },
  { key: "familyMembers", table: "familyMembers", label: "家族", read: each((r, _uid, i) => normalizeFamilyMember(r, i)) },
  { key: "moodLogs", table: "moodLogs", label: "気持ちの記録", read: each(normalizeMoodLog) },
  { key: "favorites", table: "favorites", label: "好きなもの", read: (raw, uid) => rawArray(raw).map((r) => ({ ...normalizeFavoriteItem(r, uid), userId: uid })).filter((f) => f.id && f.title) },
  {
    key: "diary",
    table: "diaryMonths",
    label: "日記（月ごと）",
    pack: (rows) => [...rows.values()].flatMap((m) => rawArray(m.entries)),
    unpack: (raw) => {
      if (!Array.isArray(raw)) return null;
      const entries = raw.map(normalizeDiaryEntry).filter((e): e is DiaryEntry => e !== null);
      return new Map([...byMonth(entries)].map(([m, es]) => [m, { entries: es }]));
    },
  },
  { key: "selfAsk", table: "selfAsk", label: "AIに聞いたこと", read: each(normalizeSelfAskRecord) },
  { key: "readingLog", table: "readingLog", label: "読書記録", read: each(normalizeReadBook) },
  {
    key: "bodyRatings",
    table: "bodyRatings",
    label: "その日の体調",
    pack: (rows) => Object.fromEntries(rows),
    unpack: (raw) => (isObj(raw) ? new Map(Object.entries(raw).map(([d, r]) => [d, readRating(r)] as const).filter((x): x is [string, Doc] => x[1] !== null)) : null),
  },
  {
    key: "money",
    table: "moneyMonths",
    label: "家計（月ごと）",
    pack: (rows) => [...rows.values()].flatMap((m) => rawArray(m.rows)),
    unpack: (raw) => {
      if (!Array.isArray(raw)) return null;
      const list = raw.map(normalizeMoneyRow).filter((r): r is MoneyRow => r !== null);
      return new Map([...moneyByMonth(list)].map(([m, rows]) => [m, { rows }]));
    },
  },
];

/** 設定。read は「読めない形なら undefined」（undefined のときは今の設定を残す） */
const arr = (read: (raw: unknown) => unknown) => (raw: unknown) => (Array.isArray(raw) ? read(raw) : undefined);
const rec = (read: (raw: unknown) => unknown) => (raw: unknown) => (isObj(raw) ? (read(raw) ?? undefined) : undefined);
export const SETTING_SECTIONS: Array<{ key: string; setting: string; read: (raw: unknown, uid: string) => unknown }> = [
  { key: "profile", setting: "profile", read: (raw, uid) => (isObj(raw) ? { ...normalizeUserProfile(raw, uid), id: uid } : undefined) },
  { key: "customEmotions", setting: "customEmotions", read: arr(normalizeCustomEmotions) },
  { key: "truthFields", setting: "truthFields", read: arr(normalizeTruthFields) },
  { key: "favoriteGenres", setting: "favoriteGenres", read: arr(normalizeFavoriteGenres) },
  { key: "favoriteInsights", setting: "favoriteInsights", read: arr(normalizeFavoriteInsights) },
  { key: "annualEvents", setting: "annualEvents", read: arr(normalizeAnnualEvents) },
  { key: "todos", setting: "todos", read: arr(normalizeTodos) },
  { key: "shopMemo", setting: "shopMemo", read: rec(normalizeShopMemo) },
  { key: "sleepGoal", setting: "sleepGoal", read: rec(normalizeSleepGoal) },
  { key: "dayMarks", setting: "dayMarks", read: rec(normalizeDayMarks) },
  { key: "dayRatings", setting: "dayRatings", read: rec(normalizeDayRatings) },
  { key: "daySwitches", setting: "daySwitches", read: rec((r) => packSwitches(normalizeSwitches(r))) },
  { key: "dayGoals", setting: "dayGoals", read: rec(normalizeDayGoals) },
  { key: "phoneSkip", setting: "phoneSkip", read: rec(normalizePhoneSkip) },
  { key: "homePhoto", setting: "homePhoto", read: rec(normalizeHomePhoto) }, // 写真そのものは入らない（photoThumbs と同じ）
  { key: "people", setting: "people", read: rec(normalizePeopleBook) },
  { key: "dailyInputs", setting: "dailyInputs", read: rec(normalizeInputs) },
  { key: "selfQA", setting: "selfQA", read: rec(normalizeSelfQA) },
  { key: "likes", setting: "likes", read: rec(normalizeLikes) },
  { key: "selfBook", setting: "selfBook", read: rec((v) => v) },
  { key: "pastGrowth", setting: "pastGrowth", read: rec(normalizePastState) },
  { key: "monthPlan", setting: "monthPlan", read: rec(normalizeMonthPlan) },
  { key: "readingLogMeta", setting: "readingLogMeta", read: rec((r) => r) },
  { key: "geminiWords", setting: "geminiWords", read: arr((r) => rawArray(r).filter((x) => typeof x === "string")) },
  { key: "geminiStyle", setting: "geminiStyle", read: rec(normalizeStyle) },
  { key: "moneyStartYear", setting: "moneyStartYear", read: (raw) => (typeof raw === "number" ? normalizeStartYear(raw) : undefined) },
  { key: "moneyBalance", setting: "moneyBalance", read: rec(normalizeBalance) },
  { key: "moneyBanks", setting: "moneyBanks", read: rec(normalizeAnchors) },
  { key: "moneyMarks", setting: "moneyMarks", read: rec(normalizeMarks) },
  { key: "moneyEvents", setting: "moneyEvents", read: arr(normalizeEvents) },
  { key: "moneyOnTimeline", setting: "moneyOnTimeline", read: arr(normalizeYears) },
  { key: "selfReviewedAt", setting: "selfReviewedAt", read: (raw) => (typeof raw === "string" ? raw : undefined) },
];

/** 読み取ったバックアップ。入っていない表・設定は載らない（今のを残す） */
export interface ParsedBackup {
  tables: Map<Table, Map<string, Doc>>;
  settings: Map<string, unknown>;
}

/** 保存先の中身 → 書き出すファイルの中身 */
export const exportFrom = (tables: ReadonlyMap<Table, Rows>): ExportedData => {
  const out: ExportedData = { profile: null };
  for (const s of TABLE_SECTIONS) {
    const rows: Rows = tables.get(s.table) ?? new Map();
    out[s.key] = s.pack ? s.pack(rows) : [...rows.values()];
  }
  const settings = tables.get("settings");
  for (const s of SETTING_SECTIONS) {
    const v = settings?.get(s.setting)?.value;
    if (v !== undefined && v !== null) out[s.key] = v;
  }
  return out;
};

/** 毎朝4時のサーバーのバックアップ（保存先の形そのまま）を、書き出しと同じ形にする */
const fromServerBackup = (data: Doc): ExportedData => {
  const tables = new Map<Table, Rows>();
  for (const [name, rows] of Object.entries(data)) if (isObj(rows)) tables.set(name as Table, new Map(Object.entries(rows).filter((x): x is [string, Doc] => isObj(x[1]))));
  const out = exportFrom(tables);
  for (const s of TABLE_SECTIONS) if (!tables.has(s.table)) delete out[s.key];
  return out;
};

/** 読み込んだ記録は今ログインしている人のものとして扱う。中身が何も無いファイルは弾く */
export const parseBackup = (uid: string, data: unknown): ParsedBackup => {
  if (!isObj(data)) throw new Error("バックアップの形式が読み取れませんでした");
  const source = data.kind === "serverBackup" && isObj(data.data) ? fromServerBackup(data.data) : data;

  const tables = new Map<Table, Map<string, Doc>>();
  let records = 0;
  for (const s of TABLE_SECTIONS) {
    if (source[s.key] === undefined || source[s.key] === null) continue;
    let rows: Map<string, Doc> | null = null;
    if (s.unpack) rows = s.unpack(source[s.key]);
    else if (s.read && Array.isArray(source[s.key])) rows = new Map(s.read(source[s.key], uid).map((r) => [String(r.id), clean(r) as unknown as Doc]));
    if (!rows) continue;
    tables.set(s.table, rows);
    records += rows.size;
  }
  const settings = new Map<string, unknown>();
  for (const s of SETTING_SECTIONS) {
    const v = s.read(source[s.key], uid);
    if (v !== undefined) settings.set(s.setting, clean(v));
  }
  // 中身が何も読み取れないファイルで、今の記録を消してしまわないように
  if (records === 0 && !settings.has("profile")) throw new Error("バックアップに復元できるデータが入っていませんでした");
  return { tables, settings };
};

/** 置き換えの手順。先に全部書いて、バックアップに無いものを最後に消す（途中で切れても記録が欠けない） */
export const backupOps = (parsed: ParsedBackup, existing: ReadonlyMap<Table, Rows>): BatchOp[] => {
  const sets: BatchOp[] = [];
  const removes: BatchOp[] = [];
  for (const [table, rows] of parsed.tables) {
    for (const [id, value] of rows) sets.push({ table, id, value });
    for (const id of existing.get(table)?.keys() ?? []) if (!rows.has(id)) removes.push({ table, id, value: null });
  }
  for (const [id, value] of parsed.settings) sets.push({ table: "settings", id, value: { value } });
  return [...sets, ...removes];
};

/** 手紙は昔「宛先ごとに letters の一覧を持つ」形だった。1通ずつに広げる */
const flattenLegacies = (value: unknown, uid: string): LegacyItem[] => {
  const out: LegacyItem[] = [];
  for (const entry of rawArray(value)) {
    const row = isObj(entry) ? entry : {};
    if (Array.isArray(row.letters)) {
      const targetName = typeof row.targetName === "string" ? row.targetName : undefined;
      for (const letter of row.letters) {
        const n = normalizeLegacyItem(letter, uid);
        out.push({ ...n, id: n.id || newId(), category: "message", forWho: n.forWho ?? targetName });
      }
    } else {
      const n = normalizeLegacyItem(row, uid);
      out.push({ ...n, id: n.id || newId() });
    }
  }
  return out;
};
