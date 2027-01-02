// src/domain/askRecords.ts — AIに聞くときに使う記録の全部（2026-12-26 本人「お金以外もだよ、このアプリ内のデータ全部のイメージで」）
//
// 記録の種類を足したら：①ここに項目を足す ②store/askRecords.ts で読む ③askSources.ts の一覧に「どう渡すか」を書く ④askDocs.ts か askOverview.ts で文にする。
// ③を忘れると tests/askSources.test.ts が落ちる。
import type { BodyDay } from "./body";
import { DEFAULT_GOALS, type DayGoals } from "./dayGoals";
import { DEFAULT_SLEEP_GOAL, type SleepGoal } from "./sleepScore";
import { NO_SKIP, type PhoneSkip } from "./appKind";
import type { DayRatings } from "./dayRating";
import type { DailyInputs, Ratings } from "./dailyInput";
import type { DiaryIndex } from "./diaryIndex";
import type {
  AnnualEvent, BucketItem, Companion, CounterItem, CounterLog, DiaryEntry, Emotion, Experiment, FamilyMember, FavoriteGenre, FavoriteInsight, FavoriteItem,
  GrowthLog, LegacyItem, LifeLog, MoodLog, StrategyItem, TodoItem, TruthField, UserProfile,
} from "./models";
import { DEFAULT_START_YEAR, type MoneyRow } from "./money";
import type { Work } from "./growth";
import type { WorkWord } from "./growthShare";
import { NO_BALANCE, type Balance } from "./moneyBalance";
import { NO_ANCHORS, type Anchors } from "./moneyBank";
import { NO_MARKS, type MoneyEvent, type MoneyMarks } from "./moneyInsight";
import type { MonthPlan } from "./monthPlan";
import type { PeopleBook } from "./people";
import type { PhoneMap } from "./phone";
import type { ReadBook } from "./readingLog";
import { NO_LIKES, type LikesBook } from "./likes";
import { emptySelfQA, type SelfQA } from "./selfQA";

/** 過去に聞いたこと（selfAsk.ts の SelfAskRecord のうち使う所） */
export interface PastAsk {
  id: string;
  q: string;
  at: string;
  answer: string;
  /** 手紙を渡して答えたもの */
  letters?: true;
}

export interface AskRecords {
  today: string;
  /* 日記 */
  entries: DiaryEntry[];
  idx: DiaryIndex;
  inputs: DailyInputs;
  /* 体調・からだ・部屋 */
  ratings: Ratings;
  body: BodyDay[];
  /** スマホの使用時間（日付ごと） */
  phone: PhoneMap;
  /** 今日の一日（1〜4）。5段階の頃の分も直してある */
  dayRatings: DayRatings;
  /** 5段階のまん中（3）のままの日 */
  dayMiddle: string[];
  /** コンディションの計算に入れないアプリ */
  phoneSkip: PhoneSkip;
  /** 寝る時刻の目標（睡眠の点の計算に使う） */
  sleepGoal: SleepGoal;
  /** 睡眠の長さとスマホの、1日の目標 */
  dayGoals: DayGoals;
  /** 日付 → その日の部屋の平均 */
  room: Record<string, { temp: number; hum: number }>;
  moodLogs: MoodLog[];
  emotions: Emotion[];
  /* 年表・家族・人 */
  lifeLogs: LifeLog[];
  growthLogs: GrowthLog[];
  works: Work[];
  workWords: WorkWord[];
  family: FamilyMember[];
  annualEvents: AnnualEvent[];
  people: PeopleBook;
  companions: Companion[];
  /* 自分 */
  profile: UserProfile | null;
  qa: SelfQA;
  /** 好きの種類・時期・いちばん */
  likes: LikesBook;
  strategies: StrategyItem[];
  truthFields: TruthField[];
  favorites: FavoriteItem[];
  favoriteGenres: FavoriteGenre[];
  favoriteInsights: FavoriteInsight[];
  /** 前の形の自分の説明書（中身の形は決まっていない） */
  selfBook: unknown;
  pastAsks: PastAsk[];
  /* 読書 */
  books: ReadBook[];
  /* これから */
  todos: TodoItem[];
  shopMemo: string;
  buckets: BucketItem[];
  letters: LegacyItem[];
  monthPlan: MonthPlan | null;
  /* お金 */
  money: MoneyRow[];
  moneyStart: number;
  moneyMarks: MoneyMarks;
  moneyEvents: MoneyEvent[];
  balance: Balance;
  banks: Anchors;
  /* 今は画面の無い古い記録 */
  counterItems: CounterItem[];
  counterLogs: CounterLog[];
  experiments: Experiment[];
  /** 読めなかった種類（「記録が無い」と答えないように、AIにも本人にも伝える） */
  failed: string[];
}

export const emptyRecords = (today: string): AskRecords => ({
  today, entries: [], idx: {}, inputs: {}, ratings: {}, dayRatings: {}, dayMiddle: [], phoneSkip: NO_SKIP, body: [], phone: {}, room: {}, moodLogs: [], emotions: [], lifeLogs: [], growthLogs: [], works: [], workWords: [], family: [], annualEvents: [],
  people: { people: [], relations: [] }, companions: [], profile: null, qa: emptySelfQA(), likes: NO_LIKES, strategies: [], truthFields: [], favorites: [], favoriteGenres: [], favoriteInsights: [],
  selfBook: undefined, pastAsks: [], books: [], todos: [], shopMemo: "", sleepGoal: DEFAULT_SLEEP_GOAL, dayGoals: DEFAULT_GOALS, buckets: [], letters: [], monthPlan: null, money: [], moneyStart: DEFAULT_START_YEAR, moneyMarks: NO_MARKS,
  moneyEvents: [], balance: NO_BALANCE, banks: NO_ANCHORS, counterItems: [], counterLogs: [], experiments: [], failed: [],
});

/* ------------------------------------------------------------ 文にするときの小さな道具 */

export const clip = (s: string | undefined, n: number): string => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};
/** くらべるための形：全角半角・大文字小文字・空白・ひらがなカタカナの違いを見ない */
export const flat = (s: string): string =>
  s.normalize("NFKC").toLowerCase().replace(/[\s・…]+/g, "").replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
/** 口座・カード・電話の番号のような長い数字は消す（AIに渡さない） */
export const noNumbers = (s: string): string => s.normalize("NFKC").replace(/\d(?:[-\s*]?\d){3,}/g, (m) => (/^(19|20)\d\d$/.test(m) ? m : "…"));
export const shiftDay = (date: string, n: number): string => new Date(Date.parse(date) + n * 86_400_000).toISOString().slice(0, 10);
export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export interface Span {
  from: string;
  to: string;
}
export const inSpan = (date: string, s: Span): boolean => date >= s.from && date <= s.to;
export const spanText = (s: Span): string => {
  const [y, y2] = [s.from.slice(0, 4), s.to.slice(0, 4)];
  if (s.from.endsWith("-01-01") && (s.to.endsWith("-12-31"))) return y === y2 ? `${y}年` : `${y}〜${y2}年`;
  if (s.from === s.to) return s.from.replaceAll("-", "/");
  return `${s.from.replaceAll("-", "/")}〜${(y === y2 ? s.to.slice(5) : s.to).replaceAll("-", "/")}`;
};
/** 長い日付の列を、1件ずつが長くなりすぎないように切って、全体を max 文字までにする（短い行は切らず、長い行だけを同じ長さにそろえる） */
export const fitLines = (lines: string[], max: number): string[] => {
  const total = lines.reduce((n, l) => n + l.length + 1, 0);
  if (total <= max || lines.length === 0) return lines;
  const sizes = lines.map((l) => l.length + 1).sort((a, b) => a - b);
  let left = max;
  let cap = 0;
  for (let i = 0; i < sizes.length; i++) {
    cap = left / (sizes.length - i);
    if (sizes[i] > cap) break;
    left -= sizes[i];
  }
  const n = Math.max(1, Math.floor(cap) - 1);
  return lines.map((l) => (l.length > n ? l.slice(0, n) : l));
};

/** 渡す前に伏せるもの：パスワード・口座やカードの番号・鍵・細かい座標（日記やメモに書いてあっても送らない） */
export const hideSecrets = (s: string): string =>
  s
    .replace(/(パスワード|暗証番号|口座番号|カード番号|マイナンバー|password|passcode|api ?キー|api ?key)(\s*(?:は|:|：|=|＝)?\s*[「『]?)[A-Za-z0-9!-/:-@[-`{-~]{4,}/gi, "$1$2（伏せた）")
    .replace(/(?<!\d)\d{4}[- ]?\d{4}[- ]?\d{4}(?:[- ]?\d{1,7})?(?!\d)/g, "（番号）")
    .replace(/AIza[\w-]{20,}/g, "（鍵）")
    .replace(/-?\d{2,3}\.\d{4,}(\s*[,、]\s*-?\d{2,3}\.\d{4,})?/g, "（座標）");
