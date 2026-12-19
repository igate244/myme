// src/domain/backup.ts — バックアップ（書き出した JSON）を読み取って、今の形に揃える
//
// 端末内 DB（Dexie）にもクラウド（Firestore）にも同じ形で入れられるよう、読み取りだけをここにまとめた。
// 旧 MYME のバックアップ（古い項目名・宛先ごとの手紙など）もここで吸収する。

import { newId as uuidv4 } from "../utils/id";
import type {
  UserProfile, LifeLog, BucketItem, StrategyItem, Companion, Experiment, LegacyItem,
  CounterItem, CounterLog, GrowthLog, FamilyMember, MoodLog, Emotion, TruthField,
  FavoriteItem, FavoriteGenre, FavoriteInsight, AnnualEvent, TodoItem, DiaryEntry,
} from "./models";
import {
  normalizeUserProfile, normalizeLifeLog, normalizeBucketItem, normalizeStrategyItem,
  normalizeMoodLog, normalizeCustomEmotions, normalizeTruthFields,
  normalizeCompanion, normalizeExperiment, normalizeLegacyItem,
  normalizeCounterItem, normalizeCounterLog, normalizeGrowthLog, normalizeFamilyMember,
  normalizeFavoriteItem, normalizeFavoriteGenres, normalizeFavoriteInsights, normalizeAnnualEvents, normalizeTodos, normalizeDiaryEntry,
  rawArray,
} from "./models";

const isNotNull = <T>(value: T | null): value is T => value !== null;

export interface ParsedBackup {
  profile: UserProfile | null;
  lifeLog: LifeLog[];
  bucketList: BucketItem[];
  strategies: StrategyItem[];
  companions: Companion[];
  experiments: Experiment[];
  legacies: LegacyItem[];
  counterItems: CounterItem[];
  counterLogs: CounterLog[];
  growthLogs: GrowthLog[];
  familyMembers: FamilyMember[];
  moodLogs: MoodLog[];
  /** null ＝ バックアップに入っていない（今の設定を消さずに残す） */
  customEmotions: Emotion[] | null;
  truthFields: TruthField[] | null;
  favorites: FavoriteItem[] | null;
  favoriteGenres: FavoriteGenre[] | null;
  favoriteInsights: FavoriteInsight[] | null;
  annualEvents: AnnualEvent[] | null;
  todos: TodoItem[] | null;
  diary: DiaryEntry[] | null;
}

/** 読み込んだ記録は今ログインしている人のものとして扱う。中身が何も無いファイルは弾く */
export const parseBackup = (userId: string, data: unknown): ParsedBackup => {
  if (typeof data !== "object" || data === null) {
    throw new Error("バックアップの形式が読み取れませんでした");
  }
  const source = data as Record<string, unknown>;

  const profileRaw = source.profile;
  const lifeLog = rawArray(source.lifeLog).map((row) => ({ ...normalizeLifeLog(row, userId), userId }));
  const bucketList = rawArray(source.bucketList).map((row) => ({ ...normalizeBucketItem(row, userId), userId }));
  const strategies = rawArray(source.strategies).map((row) => ({ ...normalizeStrategyItem(row, userId), userId }));
  const companions = rawArray(source.companions).map((row) => ({ ...normalizeCompanion(row, userId), userId }));
  const experiments = rawArray(source.experiments).map((row) => ({ ...normalizeExperiment(row, userId), userId }));
  // 読み込んだ記録は今ログインしている人のものとして扱う（別アカウントで作ったバックアップでも見えるように）
  const legacies = flattenLegacies(source.legacies, userId).map((row) => ({ ...row, userId }));
  const counterItems = rawArray(source.counterItems).map((row, index) => ({ ...normalizeCounterItem(row, userId, index), userId }));
  const counterLogs = rawArray(source.counterLogs).map(normalizeCounterLog).filter(isNotNull);
  const growthLogs = rawArray(source.growthLogs).map(normalizeGrowthLog);
  const familyMembers = rawArray(source.familyMembers).map((row, index) => normalizeFamilyMember(row, index));
  const moodLogs = rawArray(source.moodLogs).map(normalizeMoodLog).filter(isNotNull);
  // 古いバックアップ（気持ちの設定が無い）を読んだときは、今の設定を消さずに残す
  const customEmotions = Array.isArray(source.customEmotions) ? normalizeCustomEmotions(source.customEmotions) : null;
  const truthFields = Array.isArray(source.truthFields) ? normalizeTruthFields(source.truthFields) : null;
  // 好きなもの（2026-12-19〜）。これより古いバックアップを読んだときは、今の好きなものを消さずに残す
  const favorites = Array.isArray(source.favorites)
    ? source.favorites.map((row) => normalizeFavoriteItem(row, userId)).filter((f) => f.id && f.title).map((f) => ({ ...f, userId }))
    : null;
  const favoriteGenres = Array.isArray(source.favoriteGenres) ? normalizeFavoriteGenres(source.favoriteGenres) : null;
  const favoriteInsights = Array.isArray(source.favoriteInsights) ? normalizeFavoriteInsights(source.favoriteInsights) : null;
  const annualEvents = Array.isArray(source.annualEvents) ? normalizeAnnualEvents(source.annualEvents) : null;
  // やること（2026-12-20〜）。古いバックアップでは今のやることを残す
  const todos = Array.isArray(source.todos) ? normalizeTodos(source.todos) : null;
  // 日記（2026-12-20〜）。古いバックアップでは今の日記を残す
  const diary = Array.isArray(source.diary) ? source.diary.map(normalizeDiaryEntry).filter(isNotNull) : null;

  const totalRecords =
    lifeLog.length + bucketList.length + strategies.length + companions.length +
    experiments.length + legacies.length + counterItems.length + growthLogs.length + familyMembers.length +
    (favorites?.length ?? 0) + (diary?.length ?? 0);

  // 中身が何も読み取れないファイルで既存データを消してしまわないよう先に弾く
  if (totalRecords === 0 && (typeof profileRaw !== "object" || profileRaw === null)) {
    throw new Error("バックアップに復元できるデータが入っていませんでした");
  }

  const profile = profileRaw ? normalizeUserProfile(profileRaw, userId) : null;

  return {
    profile, lifeLog, bucketList, strategies, companions, experiments, legacies, counterItems, counterLogs,
    growthLogs, familyMembers, moodLogs, customEmotions, truthFields, favorites, favoriteGenres, favoriteInsights, annualEvents, todos, diary,
  };
};

/**
 * 遺すもの（旧・伝承の書）は以前「宛先ごとに letters 配列を持つ」形式だった。
 * その形式のバックアップも 1 通ずつの形に展開して読み込めるようにする。
 */
const flattenLegacies = (value: unknown, userId: string): LegacyItem[] => {
  const result: LegacyItem[] = [];

  for (const entry of rawArray(value)) {
    const row = typeof entry === "object" && entry !== null ? (entry as Record<string, unknown>) : {};
    const letters = row.letters;

    if (Array.isArray(letters)) {
      const targetName = typeof row.targetName === "string" ? row.targetName : undefined;
      for (const letter of letters) {
        const normalized = normalizeLegacyItem(letter, userId);
        result.push({
          ...normalized,
          id: normalized.id || uuidv4(),
          category: "message",
          forWho: normalized.forWho ?? targetName,
        });
      }
      continue;
    }

    const normalized = normalizeLegacyItem(row, userId);
    result.push({ ...normalized, id: normalized.id || uuidv4() });
  }

  return result;
};
