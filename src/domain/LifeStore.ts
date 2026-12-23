// src/domain/LifeStore.ts
//
// 画面側が使うデータ操作の窓口。実装（IndexedDB / Dexie）は infrastructure 側にある。
// 画面はこのインターフェースだけを見るので、保存先を差し替えても画面は変えなくて済む。

import type { DiaryStyle } from "./aiDiary";
import type { SelfBook } from "./selfBook";
import type { SelfQA } from "./selfQA";
import type { DailyInputs } from "./dailyInput";
import type { DiaryIndex } from "./diaryIndex";
import type { MonthPlan } from "./monthPlan";
import type { ReadBook } from "./readingLog";
import type { SelfAskRecord } from "./selfAsk";
import type { PeopleBook } from "./people";

/** 毎朝4時のサーバーのバックアップ（2026-12-23）。MYME がドライブに作って、サーバーのサービスアカウントに共有したファイル */
export interface ServerBackupConfig {
  folderId: string;
  backupFileId: string;
  todoFileId: string;
  sharedWith: string;
  startedAt: string;
}
/** サーバーが書く「前回の結果」 */
export interface ServerBackupLast {
  ok: boolean;
  at: string;
  date?: string;
  bytes?: number;
  error?: string;
}

export interface DriveLink {
  id: string;
  name: string;
  /** 最後に取り込んだときのファイルの更新日時（ISO） */
  importedModified?: string;
  /** 最後に取り込んだ日時（ISO） */
  importedAt?: string;
}
import type {
  UserProfile, UserProfileInput,
  LifeLog, LifeLogInput,
  BucketItem, BucketItemInput,
  StrategyItem, StrategyItemInput,
  Companion, CompanionInput,
  LegacyItem, LegacyItemInput,
  CounterItem, CounterItemInput, CounterLog,
  GrowthLog, FamilyMember,
  MoodLog, Emotion, TruthField,
  FavoriteItem, FavoriteItemInput, FavoriteGenre, FavoriteInsight, AnnualEvent, TodoItem, DiaryEntry,
  ExportedData,
} from "./models";

export interface LifeStore {
  /* ---------------------------------------------------------- プロフィール */
  getUserProfile(userId: string): Promise<UserProfile | null>;
  saveUserProfile(userId: string, input: UserProfileInput): Promise<UserProfile>;

  /* ------------------------------------------------------------ ライフログ（きろく）*/
  getLifeLogs(userId: string): Promise<LifeLog[]>;
  addLifeLog(userId: string, input: LifeLogInput): Promise<LifeLog>;
  updateLifeLog(userId: string, itemId: string, input: LifeLogInput): Promise<LifeLog>;
  deleteLifeLog(userId: string, itemId: string): Promise<void>;

  /* -------------------------------------------------------------- やりたいこと */
  getBucketList(userId: string): Promise<BucketItem[]>;
  addBucketItem(userId: string, input: BucketItemInput): Promise<BucketItem>;
  updateBucketItem(userId: string, itemId: string, input: BucketItemInput): Promise<BucketItem>;
  deleteBucketItem(userId: string, itemId: string): Promise<void>;

  /* -------------------------------------------------------------- 真理図鑑・名言 */
  getStrategies(userId: string): Promise<StrategyItem[]>;
  addStrategyItem(userId: string, input: StrategyItemInput): Promise<StrategyItem>;
  updateStrategyItem(userId: string, itemId: string, input: StrategyItemInput): Promise<StrategyItem>;
  deleteStrategyItem(userId: string, itemId: string): Promise<void>;

  /* ------------------------------------------------- 気持ちの記録・設定 */
  getMoodLogs(): Promise<MoodLog[]>;
  saveMoodLog(log: MoodLog): Promise<void>;
  deleteMoodLog(id: string): Promise<void>;
  getCustomEmotions(): Promise<Emotion[]>;
  saveCustomEmotions(emotions: Emotion[]): Promise<void>;
  getTruthFields(): Promise<TruthField[]>;
  /** 「自分の説明書」を最後に見直した日（YYYY-MM-DD）。2026-12 追加 */
  getSelfReviewedAt(): Promise<string | undefined>;
  saveSelfReviewedAt(date: string): Promise<void>;
  saveTruthFields(fields: TruthField[]): Promise<void>;

  /* ------------------------------------------------------------ 人物図鑑 */
  getCompanions(userId: string): Promise<Companion[]>;
  addCompanion(userId: string, input: CompanionInput): Promise<Companion>;
  updateCompanion(userId: string, itemId: string, input: CompanionInput): Promise<Companion>;
  deleteCompanion(userId: string, itemId: string): Promise<void>;

  /* -------------------------------------------------------------- 遺すもの */
  getLegacies(userId: string): Promise<LegacyItem[]>;
  addLegacyItem(userId: string, input: LegacyItemInput): Promise<LegacyItem>;
  /** 手紙の編集。ID と作成時刻は保ったまま内容だけ差し替える */
  updateLegacyItem(userId: string, itemId: string, input: LegacyItemInput): Promise<LegacyItem>;
  deleteLegacyItem(userId: string, itemId: string): Promise<void>;

  /* ------------------------------------------------------------ カウンター */
  getCounterItems(userId: string): Promise<CounterItem[]>;
  addCounterItem(userId: string, input: CounterItemInput): Promise<CounterItem>;
  /** 項目の編集。記録した履歴は保持される */
  updateCounterItem(userId: string, itemId: string, input: CounterItemInput): Promise<CounterItem>;
  updateCounterOrder(userId: string, orderedIds: string[]): Promise<void>;
  deleteCounterItem(userId: string, itemId: string): Promise<void>;

  /** 全項目の履歴をまとめて取得する（項目ごとに問い合わせると件数分の往復が発生するため） */
  getAllCounterLogs(userId: string): Promise<Record<string, CounterLog[]>>;
  getCounterLogs(userId: string, itemId: string): Promise<CounterLog[]>;
  /** 指定日に 1 件追加する。戻り値はその項目の最新の履歴一覧 */
  addCounterLog(userId: string, itemId: string, date: string, value?: number): Promise<CounterLog[]>;
  /** 指定日の記録を value 1 件に置き換える（value <= 0 ならその日の記録を消す） */
  setCounterLogValue(userId: string, itemId: string, date: string, value: number): Promise<CounterLog[]>;
  /** 指定日の記録を 1 件だけ取り消す */
  removeCounterLog(userId: string, itemId: string, date: string): Promise<CounterLog[]>;

  /* -------------------------------------------------------------- 子どもの記録（きろく）*/
  getGrowthLogs(childId?: string): Promise<GrowthLog[]>;
  saveGrowthLog(log: GrowthLog): Promise<void>;
  deleteGrowthLog(id: string): Promise<void>;

  getFamilyMembers(): Promise<FamilyMember[]>;
  saveFamilyMember(member: FamilyMember): Promise<void>;
  deleteFamilyMember(id: string): Promise<void>;

  /* ------------------------------------------------------------ 好きなもの */
  getFavorites(userId: string): Promise<FavoriteItem[]>;
  addFavorite(userId: string, input: FavoriteItemInput): Promise<FavoriteItem>;
  updateFavorite(userId: string, itemId: string, input: FavoriteItemInput): Promise<FavoriteItem>;
  deleteFavorite(userId: string, itemId: string): Promise<void>;
  getFavoriteGenres(): Promise<FavoriteGenre[]>;
  saveFavoriteGenres(genres: FavoriteGenre[]): Promise<void>;
  getFavoriteInsights(): Promise<FavoriteInsight[]>;
  saveFavoriteInsights(insights: FavoriteInsight[]): Promise<void>;

  /* ---------------------------------------------------------- 毎年くる日 */
  getAnnualEvents(): Promise<AnnualEvent[]>;
  saveAnnualEvents(events: AnnualEvent[]): Promise<void>;
  /** やること（2026-12-20 追加） */
  getTodos(): Promise<TodoItem[]>;
  /** 日記（2026-12-20 追加） */
  getDiary(): Promise<DiaryEntry[]>;
  /** previousDate：日付を変えたときの前の日付 */
  saveDiaryEntry(entry: DiaryEntry, previousDate?: string): Promise<void>;
  deleteDiaryEntry(entry: DiaryEntry): Promise<void>;
  /** 10年日記の取り込み（同じ id はMYMEで直したもの以外を書きかえる） */
  importDiary(entries: DiaryEntry[]): Promise<{ added: number; updated: number; kept: number }>;
  /** 過去写真をまとめて日記につける（日付→写真の一覧）。つけた日数を返す */
  attachDiaryPhotos(byDate: Map<string, string[]>): Promise<number>;
  /** 日記の写真の小さい版（data: URL）。ドライブの連携が切れていても一覧に出せるように置いておく（2026-12-20） */
  getPhotoThumb(id: string): Promise<string | null>;
  /** Gemini の APIキー（本人が設定に貼る。2026-12-20） */
  getGeminiKey(): Promise<string>;
  saveGeminiKey(key: string): Promise<void>;
  /** 声で日記の単語帳（名前や地名の書き方。2026-12-20） */
  getGeminiWords(): Promise<string[]>;
  saveGeminiWords(words: string[]): Promise<void>;
  /** 声で日記の文体（説明書と見本。2026-12-20） */
  getGeminiStyle(): Promise<DiaryStyle | null>;
  saveGeminiStyle(style: DiaryStyle | null): Promise<void>;
  /** じぶん＝自分の説明書（テーマ別の一言・AIが見た自分・ズレ） */
  getSelfBook(): Promise<SelfBook>;
  saveSelfBook(book: SelfBook): Promise<void>;
  /** じぶん＝質問に答える説明書（12-20 夜〜）。selfBook はそのまま残す */
  getSelfQA(): Promise<SelfQA>;
  saveSelfQA(qa: SelfQA): Promise<void>;
  /** その日のインプット（本・曲・映画・言葉）の1行 */
  getDailyInputs(): Promise<DailyInputs>;
  saveDailyInput(date: string, text: string | null): Promise<void>;
  /** 日記の要約（索引）。id → 要約 */
  getDiaryIndex(): Promise<DiaryIndex>;
  saveDiaryIndex(items: DiaryIndex): Promise<void>;
  /** 日記の日付を別の月に変えたとき、前の月の要約を消す */
  removeDiaryIndex(id: string, date: string): Promise<void>;
  /** 月初の作戦会議（最後に出したもの） */
  /** 読書記録アプリから取り込んだ本・漫画（取り込み直すと入れかわる） */
  getReadingLog(): Promise<{ books: ReadBook[]; importedAt?: string }>;
  saveReadingLog(books: ReadBook[], importedAt: string): Promise<void>;
  /** 「自分についてAIに聞く」の質問と答え（全部。古い順） */
  getSelfAskLog(): Promise<SelfAskRecord[]>;
  saveSelfAskRecord(r: SelfAskRecord): Promise<void>;
  deleteSelfAskRecord(id: string): Promise<void>;
  /** 人と関係性（人間図鑑から取り込み、以後は MYME で持つ） */
  getPeople(): Promise<PeopleBook>;
  /** ドライブで選んだ、ほかのアプリのファイル（読書記録・人間図鑑）。一度選ぶと「最新を取り込む」と自動取り込みに使う */
  getDriveLink(kind: "reading" | "zukan"): Promise<DriveLink | null>;
  saveDriveLink(kind: "reading" | "zukan", link: DriveLink | null): Promise<void>;
  /** 毎朝4時のサーバーのバックアップの設定と前回の結果（クラウドのときだけ。この端末だけのときは null） */
  getServerBackup(): Promise<{ config: ServerBackupConfig | null; last: ServerBackupLast | null }>;
  saveServerBackup(config: ServerBackupConfig | null): Promise<void>;
  savePeople(book: PeopleBook): Promise<void>;
  getMonthPlan(): Promise<MonthPlan | null>;
  saveMonthPlan(plan: MonthPlan): Promise<void>;
  savePhotoThumb(id: string, dataUrl: string): Promise<void>;
  saveTodos(todos: TodoItem[]): Promise<void>;

  /* ---------------------------------------------------- バックアップ入出力 */
  exportAllData(userId: string): Promise<ExportedData>;
  importData(userId: string, data: unknown): Promise<void>;
}
