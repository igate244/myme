// src/store/queries.ts — 画面が読むもの（手元の写しから、並べ方・今の形にそろえて取り出す）
//
// どの表・どの設定を見るか（deps）と、取り出し方（build）を1つずつ書く。
// 見ている所が変わらない限り、前に作った結果をそのまま返す（画面の描き直しと計算を減らす）。
// 読むときに normalizeXxx() を通すので、古い形で保存された記録もここで今の形になる。
import { normalizeStyle } from "../domain/aiDiary";
import { normalizeInputs } from "../domain/dailyInput";
import { normalizeIndexItem, type DiaryIndex } from "../domain/diaryIndex";
import type { DriveLink, ServerBackupConfig, ServerBackupLast } from "../domain/LifeStore";
import { normalizeMoneyRow, normalizeStartYear, type MoneyRow } from "../domain/money";
import { normalizeBalance, unpackBalance } from "../domain/moneyBalance";
import { normalizeAnchors } from "../domain/moneyBank";
import { normalizeEvents, normalizeMarks, normalizeYears } from "../domain/moneyInsight";
import { normalizeMonthPlan } from "../domain/monthPlan";
import { normalizePeopleBook } from "../domain/people";
import { normalizeReadBook, type ReadBook } from "../domain/readingLog";
import { normalizeSelfAskRecord, sortSelfAsk, type SelfAskRecord } from "../domain/selfAsk";
import { normalizeLikes } from "../domain/likes";
import { normalizeSelfQA } from "../domain/selfQA";
import { normalizeShopMemo } from "../domain/shopMemo";
import { normalizeSleepGoal } from "../domain/sleepScore";
import { normalizeWork } from "../domain/growth";
import { normalizePastState } from "../domain/pastGrowth";
import { normalizeGrowthShare, normalizeSeen, normalizeVideoLook, normalizeWorkWord } from "../domain/growthShare";
import { normalizePhoneSkip } from "../domain/appKind";
import { normalizeDayGoals } from "../domain/dayGoals";
import { normalizeSwitches } from "../domain/switches";
import { mergeDayMarks, middleDays, normalizeDayMarks, normalizeDayRatings } from "../domain/dayRating";
import {
  normalizeAnnualEvents, normalizeBucketItem, normalizeCompanion, normalizeCounterItem, normalizeCounterLog, normalizeCustomEmotions, normalizeDiaryEntry, normalizeExperiment, normalizeFamilyMember, normalizeFavoriteGenres,
  normalizeFavoriteInsights, normalizeFavoriteItem, normalizeGrowthLog, normalizeLegacyItem, normalizeLifeLog, normalizeMoodLog,
  normalizeStrategyItem, normalizeTodos, normalizeTruthFields, normalizeUserProfile,
  type DiaryEntry, type FavoriteItem, type UserProfile,
} from "../domain/models";
import type { Doc, Rows, Table } from "./tables";

/** 見る所。"settings/todos" のように書くと、その設定1つだけを見る */
export type Dep = Exclude<Table, "settings"> | `settings/${string}`;

export interface Source {
  uid: string;
  /** 表の全部の行 */
  all(table: Exclude<Table, "settings">): Doc[];
  /** 設定1つの中身 */
  setting(key: string): unknown;
}

export interface Query<T> {
  deps: Dep[];
  tables: Table[];
  build: (src: Source) => T;
}

const query = <T>(deps: Dep[], build: (src: Source) => T): Query<T> => ({
  deps,
  tables: [...new Set(deps.map((d) => (d.startsWith("settings/") ? "settings" : d) as Table))],
  build,
});

const notNull = <T>(v: T | null): v is T => v !== null;
const byDateDesc = (a: { date: string; createdAt: number }, b: { date: string; createdAt: number }): number =>
  b.date.localeCompare(a.date) || b.createdAt - a.createdAt;
const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** 日記1か月分の文書を読む（同じ文書なら前に読んだものを返す。何千件もあるので、変わった月だけ読み直す） */
const readMonths = new WeakMap<Doc, DiaryEntry[]>();
export const entriesOf = (doc: Doc | null | undefined): DiaryEntry[] => {
  if (!doc) return [];
  const known = readMonths.get(doc);
  if (known) return known;
  const list = (Array.isArray(doc.entries) ? doc.entries : []).map(normalizeDiaryEntry).filter(notNull);
  readMonths.set(doc, list);
  return list;
};

export const importedAtOf = (meta: unknown): string | undefined => {
  const at = (meta as { importedAt?: unknown } | null | undefined)?.importedAt;
  return typeof at === "string" ? at : undefined;
};

/* ---- 日記・年表 ---- */
export const diaryQ = query(["diaryMonths"], (s) => s.all("diaryMonths").flatMap(entriesOf).sort(byDateDesc));
export const diaryIndexQ = query(["diaryIndex"], (s) => {
  const out: DiaryIndex = {};
  for (const doc of s.all("diaryIndex")) {
    for (const [id, raw] of Object.entries((doc.items ?? {}) as Doc)) {
      const it = normalizeIndexItem(raw);
      if (it) out[id] = it;
    }
  }
  return out;
});
export const dailyInputsQ = query(["settings/dailyInputs"], (s) => normalizeInputs(s.setting("dailyInputs")));
export const lifeLogsQ = query(["lifeLogs"], (s) => s.all("lifeLogs").map((r) => normalizeLifeLog(r, s.uid)).sort(byDateDesc));
export const growthLogsQ = query(["growthLogs"], (s) => s.all("growthLogs").map(normalizeGrowthLog).sort(byDateDesc));
/** 子どもの作品（絵・工作・作文） */
export const worksQ = query(["works"], (s) => s.all("works").map(normalizeWork).filter(notNull));
/** 作品へのひとこと（古い順） */
export const workWordsQ = query(["workWords"], (s) => s.all("workWords").map(normalizeWorkWord).filter(notNull).sort((a, b) => a.createdAt - b.createdAt));
/** 昔の日記から成長に入れた分の控え（1回きり） */
export const pastGrowthQ = query(["settings/pastGrowth"], (s) => normalizePastState(s.setting("pastGrowth")));
/** 成長を共有している家族 */
export const growthShareQ = query(["settings/growthShare", "settings/growthShareSeen"], (s) => ({ ...normalizeGrowthShare(s.setting("growthShare")), seen: normalizeSeen(s.setting("growthShareSeen")) }));
/** 家族の写真を入れられる、空のファイルの数 */
export const workSlotsQ = query(["workSlots"], (s) => s.all("workSlots").length);
/** ドライブで開く動画の、見る許しの控え（ファイルの id → 控え） */
export const videoLooksQ = query(["videoLooks"], (s) => new Map(s.all("videoLooks").flatMap((r) => (typeof r.id === "string" && r.id ? [[r.id, normalizeVideoLook(r)] as const] : []))));
export const familyMembersQ = query(["familyMembers"], (s) =>
  s.all("familyMembers").map((r, i) => normalizeFamilyMember(r, i)).sort((a, b) => a.order - b.order),
);
/** 人物名鑑（今は画面なし。家族に足すときの下書きにだけ使う） */
export const companionsQ = query(["companions"], (s) => s.all("companions").map((r) => normalizeCompanion(r, s.uid)));
export const annualEventsQ = query(["settings/annualEvents"], (s) => normalizeAnnualEvents(s.setting("annualEvents")));

/* ---- ToDo・VISION ---- */
export const todosQ = query(["settings/todos"], (s) => normalizeTodos(s.setting("todos")));
/** 買い物メモ（1つの枠） */
export const shopMemoQ = query(["settings/shopMemo"], (s) => normalizeShopMemo(s.setting("shopMemo")));
/** 寝る時刻の目標（睡眠の点でくらべる） */
export const sleepGoalQ = query(["settings/sleepGoal"], (s) => normalizeSleepGoal(s.setting("sleepGoal")));
/** 睡眠の長さとスマホの、1日の目標 */
export const dayGoalsQ = query(["settings/dayGoals"], (s) => normalizeDayGoals(s.setting("dayGoals")));
/** 今日の一日（1〜4）。5段階だった頃の分も合わせてある */
export const dayRatingsQ = query(["settings/dayRatings", "settings/dayMarks"], (s) => mergeDayMarks(normalizeDayRatings(s.setting("dayRatings")), normalizeDayMarks(s.setting("dayMarks"))));
/** 5段階のまん中（3）のまま、まだ押し直していない日 */
export const dayMiddleQ = query(["settings/dayRatings", "settings/dayMarks"], (s) => middleDays(normalizeDayRatings(s.setting("dayRatings")), normalizeDayMarks(s.setting("dayMarks"))));
/** 日ごとのスイッチ。AIに渡す記録には入れない */
export const daySwitchesQ = query(["settings/daySwitches"], (s) => normalizeSwitches(s.setting("daySwitches")));
/** コンディションに数えないアプリ */
export const phoneSkipQ = query(["settings/phoneSkip"], (s) => normalizePhoneSkip(s.setting("phoneSkip")));
export const bucketListQ = query(["bucketList"], (s) => s.all("bucketList").map((r) => normalizeBucketItem(r, s.uid)));
export const legaciesQ = query(["legacies"], (s) => s.all("legacies").map((r) => normalizeLegacyItem(r, s.uid)));
export const monthPlanQ = query(["settings/monthPlan"], (s) => normalizeMonthPlan(s.setting("monthPlan")));

/* ---- CORE ---- */
export const profileQ = query(["settings/profile"], (s): UserProfile | null => {
  const v = s.setting("profile");
  return v ? normalizeUserProfile(v, s.uid) : null;
});
export const selfQAQ = query(["settings/selfQA"], (s) => normalizeSelfQA(s.setting("selfQA")));
export const likesQ = query(["settings/likes"], (s) => normalizeLikes(s.setting("likes")));
export const selfAskQ = query(["selfAsk"], (s): SelfAskRecord[] => sortSelfAsk(s.all("selfAsk").map(normalizeSelfAskRecord).filter(notNull)));
export const strategiesQ = query(["strategies"], (s) => s.all("strategies").map((r) => normalizeStrategyItem(r, s.uid)));
export const truthFieldsQ = query(["settings/truthFields"], (s) => normalizeTruthFields(s.setting("truthFields")));
export const favoritesQ = query(["favorites"], (s): FavoriteItem[] =>
  s.all("favorites").map((r) => normalizeFavoriteItem(r, s.uid)).sort((a, b) => b.updatedAt - a.updatedAt),
);
export const favoriteGenresQ = query(["settings/favoriteGenres"], (s) => normalizeFavoriteGenres(s.setting("favoriteGenres")));
export const favoriteInsightsQ = query(["settings/favoriteInsights"], (s) => normalizeFavoriteInsights(s.setting("favoriteInsights")));

/* ---- 家計 ---- */
/** 家計1か月分の文書を読む（変わった月だけ読み直す） */
const readMoney = new WeakMap<Doc, MoneyRow[]>();
export const moneyRowsOf = (doc: Doc | null | undefined): MoneyRow[] => {
  if (!doc) return [];
  const known = readMoney.get(doc);
  if (known) return known;
  const list = (Array.isArray(doc.rows) ? doc.rows : []).map(normalizeMoneyRow).filter(notNull);
  readMoney.set(doc, list);
  return list;
};
export const moneyQ = query(["moneyMonths"], (s) => s.all("moneyMonths").flatMap(moneyRowsOf));
export const moneyStartYearQ = query(["settings/moneyStartYear"], (s) => normalizeStartYear(s.setting("moneyStartYear")));
export const moneyBalanceQ = query(["settings/moneyBalance"], (s) => unpackBalance(normalizeBalance(s.setting("moneyBalance"))));
export const moneyBanksQ = query(["settings/moneyBanks"], (s) => normalizeAnchors(s.setting("moneyBanks")));
export const moneyMarksQ = query(["settings/moneyMarks"], (s) => normalizeMarks(s.setting("moneyMarks")));
export const moneyEventsQ = query(["settings/moneyEvents"], (s) => normalizeEvents(s.setting("moneyEvents")));
export const moneyOnTimelineQ = query(["settings/moneyOnTimeline"], (s) => normalizeYears(s.setting("moneyOnTimeline")));

/* ---- ほかのアプリから ---- */
export const readingLogQ = query(["readingLog", "settings/readingLogMeta"], (s): { books: ReadBook[]; importedAt?: string } => ({
  books: s.all("readingLog").map(normalizeReadBook).filter(notNull),
  importedAt: importedAtOf(s.setting("readingLogMeta")),
}));
export const peopleQ = query(["settings/people"], (s) => normalizePeopleBook(s.setting("people")));
const driveLink = (key: "driveLink_reading" | "driveLink_zukan"): Query<DriveLink | null> =>
  query([`settings/${key}`], (s) => {
    const v = s.setting(key) as Partial<DriveLink> | null | undefined;
    return v && typeof v.id === "string" && typeof v.name === "string" ? (v as DriveLink) : null;
  });
export const driveLinkQ = { reading: driveLink("driveLink_reading"), zukan: driveLink("driveLink_zukan") };

/* ---- 今は画面の無い古い記録（AIに聞くときにだけ読む） ---- */
export const oldRecordsQ = query(["moodLogs", "experiments", "counterItems", "counterLogs", "settings/customEmotions", "settings/selfBook"], (s) => ({
  moodLogs: s.all("moodLogs").map(normalizeMoodLog).filter(notNull),
  experiments: s.all("experiments").map((r) => normalizeExperiment(r, s.uid)),
  counterItems: s.all("counterItems").map((r, i) => normalizeCounterItem(r, s.uid, i)),
  counterLogs: s.all("counterLogs").map(normalizeCounterLog).filter(notNull),
  emotions: normalizeCustomEmotions(s.setting("customEmotions")),
  selfBook: s.setting("selfBook"),
}));

/* ---- AI ---- */
export const geminiKeyQ = query(["settings/geminiKey"], (s) => text(s.setting("geminiKey")));
export const geminiWordsQ = query(["settings/geminiWords"], (s) => {
  const v = s.setting("geminiWords");
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
});
export const geminiStyleQ = query(["settings/geminiStyle"], (s) => normalizeStyle(s.setting("geminiStyle")));

/* ---- 毎朝4時のサーバーのバックアップ ---- */
export const serverBackupQ = query(["settings/serverBackup", "settings/serverBackupLast"], (s) => {
  const c = s.setting("serverBackup") as Partial<ServerBackupConfig> | null | undefined;
  const l = s.setting("serverBackupLast") as Partial<ServerBackupLast> | null | undefined;
  return {
    config: c && typeof c === "object" && typeof c.backupFileId === "string" ? (c as ServerBackupConfig) : null,
    last: l && typeof l === "object" && typeof l.at === "string" ? (l as ServerBackupLast) : null,
  };
});

/** 手元の写しから、見ている所の参照を集める（前と同じなら作り直さない） */
export const depRefs = (q: Query<unknown>, rows: (t: Table) => Rows | null): unknown[] | null => {
  const out: unknown[] = [];
  for (const d of q.deps) {
    if (d.startsWith("settings/")) {
      const r = rows("settings");
      if (!r) return null;
      out.push(r.get(d.slice("settings/".length))?.value);
    } else {
      const r = rows(d as Table);
      if (!r) return null;
      out.push(r);
    }
  }
  return out;
};
