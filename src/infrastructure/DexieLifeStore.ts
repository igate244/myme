// src/infrastructure/DexieLifeStore.ts
//
// LifeStore を IndexedDB（Dexie）で実装したもの。
// 読み込み時は必ず normalizeXxx() を通して、古い形式で保存されたデータも
// 現在の形に揃えてから画面へ渡す。保存するのは現在の形の項目だけ。

import { normalizeReadBook, type ReadBook } from "../domain/readingLog";
import { normalizeSelfAskRecord, sortSelfAsk, type SelfAskRecord } from "../domain/selfAsk";
import { normalizePeopleBook, type PeopleBook } from "../domain/people";
import { normalizeMonthPlan, type MonthPlan } from "../domain/monthPlan";
import { normalizeInputs, type DailyInputs } from "../domain/dailyInput";
import { normalizeIndexItem, type DiaryIndex } from "../domain/diaryIndex";
import { normalizeSelfQA, type SelfQA } from "../domain/selfQA";
import { normalizeSelfBook, type SelfBook } from "../domain/selfBook";
import { attachPhotos, mergeImport } from "../domain/diary";
import { normalizeStyle, type DiaryStyle } from "../domain/aiDiary";
import { newId as uuidv4 } from "../utils/id";
import { db } from "./db";
import { parseBackup } from "../domain/backup";
import type { DriveLink, LifeStore, ServerBackupConfig, ServerBackupLast } from "../domain/LifeStore";
import type {
  UserProfile, UserProfileInput,
  LifeLog, LifeLogInput,
  BucketItem, BucketItemInput,
  StrategyItem, StrategyItemInput,
  Companion, CompanionInput,
  LegacyItem, LegacyItemInput,
  CounterItem, CounterItemInput, CounterLog,
  GrowthLog, FamilyMember,
  ExportedData, MoodLog, Emotion, TruthField,
  FavoriteItem, FavoriteItemInput, FavoriteGenre, FavoriteInsight, AnnualEvent, TodoItem, DiaryEntry,
} from "../domain/models";
import {
  normalizeUserProfile, normalizeLifeLog, normalizeBucketItem, normalizeStrategyItem,
  normalizeMoodLog, normalizeCustomEmotions, normalizeTruthFields,
  normalizeCompanion, normalizeExperiment, normalizeLegacyItem,
  normalizeCounterItem, normalizeCounterLog, normalizeGrowthLog, normalizeFamilyMember,
  normalizeFavoriteItem, normalizeFavoriteGenres, normalizeFavoriteInsights, normalizeAnnualEvents, normalizeTodos, normalizeDiaryEntry,
} from "../domain/models";

/** 日付の新しい順。同日なら作成が新しい順。 */
const byDateDesc = (a: { date: string; createdAt: number }, b: { date: string; createdAt: number }): number =>
  b.date.localeCompare(a.date) || b.createdAt - a.createdAt;

const isNotNull = <T>(value: T | null): value is T => value !== null;

export class DexieLifeStore implements LifeStore {
  /* ---------------------------------------------------------- プロフィール */

  async getUserProfile(userId: string): Promise<UserProfile | null> {
    const row = await db.userProfile.get(userId);
    return row ? normalizeUserProfile(row, userId) : null;
  }

  async saveUserProfile(userId: string, input: UserProfileInput): Promise<UserProfile> {
    const existing = await db.userProfile.get(userId);
    const now = new Date().toISOString();
    const profile: UserProfile = {
      ...input,
      id: userId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await db.userProfile.put(profile);
    return profile;
  }

  /* ------------------------------------------------------------ ライフログ（きろく）*/

  async getLifeLogs(userId: string): Promise<LifeLog[]> {
    const rows = await db.lifeLogs.where("userId").equals(userId).toArray();
    return rows.map((row) => normalizeLifeLog(row, userId)).sort(byDateDesc);
  }

  async addLifeLog(userId: string, input: LifeLogInput): Promise<LifeLog> {
    const log: LifeLog = {
      id: uuidv4(),
      userId,
      date: input.date,
      title: input.title,
      detail: input.detail,
      tags: input.tags,
      people: input.people,
      createdAt: Date.now(),
    };
    await db.lifeLogs.put(log);
    return log;
  }

  async updateLifeLog(userId: string, itemId: string, input: LifeLogInput): Promise<LifeLog> {
    const existing = await db.lifeLogs.get(itemId);
    if (!existing) throw new Error("記録が見つかりませんでした");
    const updated: LifeLog = { ...normalizeLifeLog(existing, userId), ...input };
    await db.lifeLogs.put(updated);
    return updated;
  }

  async deleteLifeLog(_userId: string, itemId: string): Promise<void> {
    await db.lifeLogs.delete(itemId);
  }

  /* -------------------------------------------------------------- やりたいこと */

  async getBucketList(userId: string): Promise<BucketItem[]> {
    const rows = await db.bucketList.where("userId").equals(userId).toArray();
    return rows.map((row) => normalizeBucketItem(row, userId));
  }

  async addBucketItem(userId: string, input: BucketItemInput): Promise<BucketItem> {
    const item: BucketItem = { ...input, id: uuidv4(), userId, createdAt: Date.now() };
    await db.bucketList.put(item);
    return item;
  }

  async updateBucketItem(userId: string, itemId: string, input: BucketItemInput): Promise<BucketItem> {
    const existing = await db.bucketList.get(itemId);
    if (!existing) throw new Error("見つかりませんでした");
    const updated: BucketItem = { ...normalizeBucketItem(existing, userId), ...input };
    await db.bucketList.put(updated);
    return updated;
  }

  async deleteBucketItem(_userId: string, itemId: string): Promise<void> {
    await db.bucketList.delete(itemId);
  }

  /* -------------------------------------------------------------- 真理図鑑・名言 */

  async getStrategies(userId: string): Promise<StrategyItem[]> {
    const rows = await db.strategies.where("userId").equals(userId).toArray();
    return rows.map((row) => normalizeStrategyItem(row, userId));
  }

  async addStrategyItem(userId: string, input: StrategyItemInput): Promise<StrategyItem> {
    const item: StrategyItem = { ...input, id: uuidv4(), userId, createdAt: new Date().toISOString() };
    await db.strategies.put(item);
    return item;
  }

  async updateStrategyItem(userId: string, itemId: string, input: StrategyItemInput): Promise<StrategyItem> {
    const existing = await db.strategies.get(itemId);
    if (!existing) throw new Error("項目が見つかりませんでした");
    const updated: StrategyItem = { ...normalizeStrategyItem(existing, userId), ...input };
    await db.strategies.put(updated);
    return updated;
  }

  async deleteStrategyItem(_userId: string, itemId: string): Promise<void> {
    await db.strategies.delete(itemId);
  }

  /* ------------------------------------------------- 気持ちの記録・設定 */

  async getMoodLogs(): Promise<MoodLog[]> {
    const rows = await db.moodLogs.toArray();
    return rows
      .map(normalizeMoodLog)
      .filter(isNotNull)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }

  async saveMoodLog(log: MoodLog): Promise<void> {
    await db.moodLogs.put(log);
  }

  async deleteMoodLog(id: string): Promise<void> {
    await db.moodLogs.delete(id);
  }

  async getCustomEmotions(): Promise<Emotion[]> {
    const row = await db.appSettings.get("customEmotions");
    return normalizeCustomEmotions(row?.value);
  }

  async saveCustomEmotions(emotions: Emotion[]): Promise<void> {
    await db.appSettings.put({ id: "customEmotions", value: emotions });
  }

  async getTruthFields(): Promise<TruthField[]> {
    const row = await db.appSettings.get("truthFields");
    return normalizeTruthFields(row?.value);
  }

  async saveTruthFields(fields: TruthField[]): Promise<void> {
    await db.appSettings.put({ id: "truthFields", value: fields });
  }

  async getSelfReviewedAt(): Promise<string | undefined> {
    const row = await db.appSettings.get("selfReviewedAt");
    return typeof row?.value === "string" ? row.value : undefined;
  }

  async saveSelfReviewedAt(date: string): Promise<void> {
    await db.appSettings.put({ id: "selfReviewedAt", value: date });
  }

  /* -------------------------------------------------------------- 人物図鑑 */

  async getCompanions(userId: string): Promise<Companion[]> {
    const rows = await db.companions.where("userId").equals(userId).toArray();
    return rows.map((row) => normalizeCompanion(row, userId));
  }

  async addCompanion(userId: string, input: CompanionInput): Promise<Companion> {
    const companion: Companion = { ...input, id: uuidv4(), userId, createdAt: Date.now() };
    await db.companions.put(companion);
    return companion;
  }

  async updateCompanion(userId: string, itemId: string, input: CompanionInput): Promise<Companion> {
    const existing = await db.companions.get(itemId);
    if (!existing) throw new Error("人物が見つかりませんでした");
    const updated: Companion = { ...normalizeCompanion(existing, userId), ...input };
    await db.companions.put(updated);
    return updated;
  }

  async deleteCompanion(_userId: string, itemId: string): Promise<void> {
    await db.companions.delete(itemId);
  }

  /* -------------------------------------------------------------- 遺すもの */

  async getLegacies(userId: string): Promise<LegacyItem[]> {
    const rows = await db.legacies.where("userId").equals(userId).toArray();
    return rows.map((row) => normalizeLegacyItem(row, userId));
  }

  async addLegacyItem(userId: string, input: LegacyItemInput): Promise<LegacyItem> {
    const item: LegacyItem = { ...input, id: uuidv4(), userId, createdAt: Date.now() };
    await db.legacies.put(item);
    return item;
  }

  // 以前は「削除してから作り直す」実装だったため、編集のたびに ID と記入日が変わっていた。
  // ここでは同じ ID・作成時刻のまま内容だけ差し替える。
  async updateLegacyItem(userId: string, itemId: string, input: LegacyItemInput): Promise<LegacyItem> {
    const existing = await db.legacies.get(itemId);
    if (!existing) throw new Error("手紙が見つかりませんでした");
    const updated: LegacyItem = { ...normalizeLegacyItem(existing, userId), ...input };
    await db.legacies.put(updated);
    return updated;
  }

  async deleteLegacyItem(_userId: string, itemId: string): Promise<void> {
    await db.legacies.delete(itemId);
  }

  /* ------------------------------------------------------------ カウンター */

  async getCounterItems(userId: string): Promise<CounterItem[]> {
    const rows = await db.counterItems.where("userId").equals(userId).toArray();
    return rows
      .map((row, index) => normalizeCounterItem(row, userId, index))
      .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
  }

  async addCounterItem(userId: string, input: CounterItemInput): Promise<CounterItem> {
    const count = await db.counterItems.where("userId").equals(userId).count();
    const item: CounterItem = { ...input, id: uuidv4(), userId, order: count, createdAt: Date.now() };
    await db.counterItems.put(item);
    return item;
  }

  // 以前は「削除してから作り直す」実装だったため、項目名を直しただけで
  // その項目に紐づく記録が全て消えていた。ここでは記録には一切触れない。
  async updateCounterItem(userId: string, itemId: string, input: CounterItemInput): Promise<CounterItem> {
    const existing = await db.counterItems.get(itemId);
    if (!existing) throw new Error("項目が見つかりませんでした");
    const updated: CounterItem = { ...normalizeCounterItem(existing, userId), ...input };
    await db.counterItems.put(updated);
    return updated;
  }

  async updateCounterOrder(_userId: string, orderedIds: string[]): Promise<void> {
    await db.transaction("rw", db.counterItems, async () => {
      for (let index = 0; index < orderedIds.length; index++) {
        await db.counterItems.update(orderedIds[index], { order: index });
      }
    });
  }

  async deleteCounterItem(_userId: string, itemId: string): Promise<void> {
    await db.transaction("rw", [db.counterItems, db.counterLogs], async () => {
      await db.counterItems.delete(itemId);
      await db.counterLogs.where("itemId").equals(itemId).delete();
    });
  }

  private async logsFor(itemId: string): Promise<CounterLog[]> {
    const rows = await db.counterLogs.where("itemId").equals(itemId).toArray();
    return rows
      .map(normalizeCounterLog)
      .filter(isNotNull)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  }

  async getCounterLogs(_userId: string, itemId: string): Promise<CounterLog[]> {
    return this.logsFor(itemId);
  }

  // 項目ごとに問い合わせると項目数だけ往復が発生するため、1 回でまとめて取得して振り分ける
  async getAllCounterLogs(userId: string): Promise<Record<string, CounterLog[]>> {
    const items = await db.counterItems.where("userId").equals(userId).toArray();
    const grouped: Record<string, CounterLog[]> = {};
    for (const item of items) {
      if (item.id) grouped[item.id] = [];
    }

    const rows = await db.counterLogs.toArray();
    for (const row of rows) {
      const log = normalizeCounterLog(row);
      if (log && grouped[log.itemId]) grouped[log.itemId].push(log);
    }

    for (const logs of Object.values(grouped)) {
      logs.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    }
    return grouped;
  }

  async addCounterLog(_userId: string, itemId: string, date: string, value = 1): Promise<CounterLog[]> {
    const draft: Omit<CounterLog, "id"> = { itemId, date, value, createdAt: Date.now() };
    await db.counterLogs.add(draft as CounterLog);
    return this.logsFor(itemId);
  }

  // 「その日の記録を消して 1 件入れ直す」処理は以前は画面側に 4 箇所散らばっていて、
  // 途中で失敗すると記録だけ消えた状態になり得たため、1 つの処理としてまとめる。
  async setCounterLogValue(_userId: string, itemId: string, date: string, value: number): Promise<CounterLog[]> {
    await db.transaction("rw", db.counterLogs, async () => {
      await db.counterLogs.where("[itemId+date]").equals([itemId, date]).delete();
      if (value > 0) {
        const draft: Omit<CounterLog, "id"> = { itemId, date, value, createdAt: Date.now() };
        await db.counterLogs.add(draft as CounterLog);
      }
    });
    return this.logsFor(itemId);
  }

  async removeCounterLog(_userId: string, itemId: string, date: string): Promise<CounterLog[]> {
    await db.transaction("rw", db.counterLogs, async () => {
      const keys = await db.counterLogs.where("[itemId+date]").equals([itemId, date]).primaryKeys();
      const lastKey = keys[keys.length - 1];
      if (typeof lastKey === "number") {
        await db.counterLogs.delete(lastKey);
      }
    });
    return this.logsFor(itemId);
  }

  /* -------------------------------------------------------------- 子どもの記録（きろく）*/

  async getGrowthLogs(childId?: string): Promise<GrowthLog[]> {
    const rows = childId
      ? await db.growthLogs.where("childId").equals(childId).toArray()
      : await db.growthLogs.toArray();
    return rows.map(normalizeGrowthLog).sort(byDateDesc);
  }

  async saveGrowthLog(log: GrowthLog): Promise<void> {
    await db.growthLogs.put(log);
  }

  async deleteGrowthLog(id: string): Promise<void> {
    await db.growthLogs.delete(id);
  }

  async getFamilyMembers(): Promise<FamilyMember[]> {
    const rows = await db.familyMembers.toArray();
    return rows.map((row, index) => normalizeFamilyMember(row, index)).sort((a, b) => a.order - b.order);
  }

  async saveFamilyMember(member: FamilyMember): Promise<void> {
    await db.familyMembers.put(member);
  }

  async deleteFamilyMember(id: string): Promise<void> {
    await db.familyMembers.delete(id);
  }

  /* ------------------------------------------------------------ 好きなもの */

  async getFavorites(userId: string): Promise<FavoriteItem[]> {
    const rows = await db.favorites.where("userId").equals(userId).toArray();
    return rows.map((row) => normalizeFavoriteItem(row, userId)).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async addFavorite(userId: string, input: FavoriteItemInput): Promise<FavoriteItem> {
    const now = Date.now();
    const item: FavoriteItem = { ...input, id: uuidv4(), userId, createdAt: now, updatedAt: now };
    await db.favorites.put(item);
    return item;
  }

  async updateFavorite(userId: string, itemId: string, input: FavoriteItemInput): Promise<FavoriteItem> {
    const existing = await db.favorites.get(itemId);
    if (!existing) throw new Error("見つかりませんでした");
    const updated: FavoriteItem = { ...normalizeFavoriteItem(existing, userId), ...input, updatedAt: Date.now() };
    await db.favorites.put(updated);
    return updated;
  }

  async deleteFavorite(_userId: string, itemId: string): Promise<void> {
    await db.favorites.delete(itemId);
  }

  async getFavoriteGenres(): Promise<FavoriteGenre[]> {
    const row = await db.appSettings.get("favoriteGenres");
    return normalizeFavoriteGenres(row?.value);
  }

  async saveFavoriteGenres(genres: FavoriteGenre[]): Promise<void> {
    await db.appSettings.put({ id: "favoriteGenres", value: genres });
  }

  async getFavoriteInsights(): Promise<FavoriteInsight[]> {
    const row = await db.appSettings.get("favoriteInsights");
    return normalizeFavoriteInsights(row?.value);
  }

  async saveFavoriteInsights(insights: FavoriteInsight[]): Promise<void> {
    await db.appSettings.put({ id: "favoriteInsights", value: insights });
  }

  async getAnnualEvents(): Promise<AnnualEvent[]> {
    const row = await db.appSettings.get("annualEvents");
    return normalizeAnnualEvents(row?.value);
  }

  async saveAnnualEvents(events: AnnualEvent[]): Promise<void> {
    await db.appSettings.put({ id: "annualEvents", value: events });
  }

  async getDiary(): Promise<DiaryEntry[]> {
    const rows = await db.diary.toArray();
    return rows.map(normalizeDiaryEntry).filter((e): e is DiaryEntry => e !== null).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }

  async saveDiaryEntry(entry: DiaryEntry): Promise<void> {
    await db.diary.put(entry);
  }

  async deleteDiaryEntry(entry: DiaryEntry): Promise<void> {
    await db.diary.delete(entry.id);
  }

  async importDiary(entries: DiaryEntry[]): Promise<{ added: number; updated: number; kept: number }> {
    const result = mergeImport(await this.getDiary(), entries);
    await db.diary.bulkPut(result.next);
    return { added: result.added, updated: result.updated, kept: result.kept };
  }

  async attachDiaryPhotos(byDate: Map<string, string[]>): Promise<number> {
    let list = await this.getDiary();
    const now = Date.now();
    const out: DiaryEntry[] = [];
    for (const [date, refs] of byDate) {
      const next = attachPhotos(list, date, refs, now);
      if (!next) continue;
      list = [...list.filter((e) => e.id !== next.id), next];
      out.push(next);
    }
    await db.diary.bulkPut(out);
    return out.length;
  }

  async getGeminiKey(): Promise<string> {
    const row = await db.appSettings.get("geminiKey");
    return typeof row?.value === "string" ? row.value : "";
  }

  async saveGeminiKey(key: string): Promise<void> {
    await db.appSettings.put({ id: "geminiKey", value: key });
  }

  async getGeminiWords(): Promise<string[]> {
    const row = await db.appSettings.get("geminiWords");
    return Array.isArray(row?.value) ? (row.value as unknown[]).filter((x): x is string => typeof x === "string") : [];
  }

  async saveGeminiWords(words: string[]): Promise<void> {
    await db.appSettings.put({ id: "geminiWords", value: words });
  }

  async getDailyInputs(): Promise<DailyInputs> {
    return normalizeInputs((await db.appSettings.get("dailyInputs"))?.value);
  }

  async saveDailyInput(date: string, text: string | null): Promise<void> {
    const cur = normalizeInputs((await db.appSettings.get("dailyInputs"))?.value);
    if (text && text.trim()) cur[date] = text.trim();
    else delete cur[date];
    await db.appSettings.put({ id: "dailyInputs", value: cur });
  }

  async getDiaryIndex(): Promise<DiaryIndex> {
    const raw = ((await db.appSettings.get("diaryIndex"))?.value ?? {}) as Record<string, unknown>;
    const out: DiaryIndex = {};
    for (const [id, v] of Object.entries(raw)) {
      const it = normalizeIndexItem(v);
      if (it) out[id] = it;
    }
    return out;
  }

  async saveDiaryIndex(items: DiaryIndex): Promise<void> {
    const cur = ((await db.appSettings.get("diaryIndex"))?.value ?? {}) as Record<string, unknown>;
    await db.appSettings.put({ id: "diaryIndex", value: { ...cur, ...items } });
  }

  async removeDiaryIndex(id: string): Promise<void> {
    const cur = { ...(((await db.appSettings.get("diaryIndex"))?.value ?? {}) as Record<string, unknown>) };
    delete cur[id];
    await db.appSettings.put({ id: "diaryIndex", value: cur });
  }

  async getReadingLog(): Promise<{ books: ReadBook[]; importedAt?: string }> {
    const v = (await db.appSettings.get("readingLog"))?.value as { books?: unknown[]; importedAt?: string } | undefined;
    return { books: (v?.books ?? []).map(normalizeReadBook).filter((b): b is ReadBook => b !== null), importedAt: v?.importedAt };
  }

  async saveReadingLog(books: ReadBook[], importedAt: string): Promise<void> {
    await db.appSettings.put({ id: "readingLog", value: { books, importedAt } });
  }

  async getSelfAskLog(): Promise<SelfAskRecord[]> {
    const v = (await db.appSettings.get("selfAsk"))?.value;
    return sortSelfAsk((Array.isArray(v) ? v : []).map(normalizeSelfAskRecord).filter((r): r is SelfAskRecord => r !== null));
  }

  async saveSelfAskRecord(r: SelfAskRecord): Promise<void> {
    const list = (await this.getSelfAskLog()).filter((x) => x.id !== r.id);
    await db.appSettings.put({ id: "selfAsk", value: [...list, r] });
  }

  async deleteSelfAskRecord(id: string): Promise<void> {
    await db.appSettings.put({ id: "selfAsk", value: (await this.getSelfAskLog()).filter((x) => x.id !== id) });
  }

  async getDriveLink(kind: "reading" | "zukan"): Promise<DriveLink | null> {
    const v = (await db.appSettings.get(`driveLink_${kind}`))?.value as Record<string, unknown> | null | undefined;
    return v && typeof v.id === "string" && typeof v.name === "string" ? (v as unknown as DriveLink) : null;
  }

  async saveDriveLink(kind: "reading" | "zukan", link: DriveLink | null): Promise<void> {
    await db.appSettings.put({ id: `driveLink_${kind}`, value: link });
  }

  // サーバーのバックアップはクラウド（Firestore）のときだけ使える
  async getServerBackup(): Promise<{ config: ServerBackupConfig | null; last: ServerBackupLast | null }> {
    return { config: null, last: null };
  }

  async saveServerBackup(): Promise<void> {
    throw new Error("毎朝のバックアップはクラウドに保存しているときだけ使える");
  }

  async getPeople(): Promise<PeopleBook> {
    return normalizePeopleBook((await db.appSettings.get("people"))?.value);
  }

  async savePeople(book: PeopleBook): Promise<void> {
    await db.appSettings.put({ id: "people", value: book });
  }

  async getMonthPlan(): Promise<MonthPlan | null> {
    return normalizeMonthPlan((await db.appSettings.get("monthPlan"))?.value);
  }

  async saveMonthPlan(plan: MonthPlan): Promise<void> {
    await db.appSettings.put({ id: "monthPlan", value: plan });
  }

  async getSelfQA(): Promise<SelfQA> {
    return normalizeSelfQA((await db.appSettings.get("selfQA"))?.value);
  }

  async saveSelfQA(qa: SelfQA): Promise<void> {
    await db.appSettings.put({ id: "selfQA", value: qa });
  }

  async getSelfBook(): Promise<SelfBook> {
    return normalizeSelfBook((await db.appSettings.get("selfBook"))?.value);
  }

  async saveSelfBook(book: SelfBook): Promise<void> {
    await db.appSettings.put({ id: "selfBook", value: book });
  }

  async getGeminiStyle(): Promise<DiaryStyle | null> {
    return normalizeStyle((await db.appSettings.get("geminiStyle"))?.value);
  }

  async saveGeminiStyle(style: DiaryStyle | null): Promise<void> {
    await db.appSettings.put({ id: "geminiStyle", value: style });
  }

  async getPhotoThumb(id: string): Promise<string | null> {
    const row = await db.appSettings.get(`thumb:${id}`);
    return typeof row?.value === "string" ? row.value : null;
  }

  async savePhotoThumb(id: string, dataUrl: string): Promise<void> {
    await db.appSettings.put({ id: `thumb:${id}`, value: dataUrl });
  }

  async getTodos(): Promise<TodoItem[]> {
    const row = await db.appSettings.get("todos");
    return normalizeTodos(row?.value);
  }

  async saveTodos(todos: TodoItem[]): Promise<void> {
    await db.appSettings.put({ id: "todos", value: todos });
  }

  /* ---------------------------------------------------- バックアップ入出力 */

  async exportAllData(userId: string): Promise<ExportedData> {
    const [profile, lifeLog, bucketList, strategies, companions, experimentRows, legacies, counterItems, counterLogRows, growthLogs, familyMembers] =
      await Promise.all([
        this.getUserProfile(userId),
        this.getLifeLogs(userId),
        this.getBucketList(userId),
        this.getStrategies(userId),
        this.getCompanions(userId),
        db.experiments.where("userId").equals(userId).toArray(),
        this.getLegacies(userId),
        this.getCounterItems(userId),
        db.counterLogs.toArray(),
        this.getGrowthLogs(),
        this.getFamilyMembers(),
      ]);
    const [moodLogs, customEmotions, truthFields] = await Promise.all([this.getMoodLogs(), this.getCustomEmotions(), this.getTruthFields()]);
    const [favorites, favoriteGenres, favoriteInsights, annualEvents, todos, diary] = await Promise.all([
      this.getFavorites(userId),
      this.getFavoriteGenres(),
      this.getFavoriteInsights(),
      this.getAnnualEvents(),
      this.getTodos(),
      this.getDiary(),
    ]);

    return {
      profile,
      lifeLog,
      bucketList,
      strategies,
      companions,
      experiments: experimentRows.map((row) => normalizeExperiment(row, userId)),
      legacies,
      counterItems,
      counterLogs: counterLogRows.map(normalizeCounterLog).filter(isNotNull),
      growthLogs,
      familyMembers,
      moodLogs,
      customEmotions,
      truthFields,
      favorites,
      favoriteGenres,
      favoriteInsights,
      annualEvents,
      todos,
      diary,
    };
  }

  async importData(userId: string, data: unknown): Promise<void> {
    const {
      profile, lifeLog, bucketList, strategies, companions, experiments, legacies, counterItems, counterLogs,
      growthLogs, familyMembers, moodLogs, customEmotions, truthFields, favorites, favoriteGenres, favoriteInsights, annualEvents, todos, diary,
    } = parseBackup(userId, data);

    await db.transaction(
      "rw",
      [
        db.userProfile, db.lifeLogs, db.bucketList, db.strategies, db.companions,
        db.experiments, db.legacies, db.counterItems, db.counterLogs,
        db.growthLogs, db.familyMembers, db.moodLogs, db.appSettings, db.favorites, db.diary,
      ],
      async () => {
        await Promise.all([
          db.userProfile.clear(), db.lifeLogs.clear(), db.bucketList.clear(),
          db.strategies.clear(), db.companions.clear(), db.experiments.clear(),
          db.legacies.clear(), db.counterItems.clear(), db.counterLogs.clear(),
          db.growthLogs.clear(), db.familyMembers.clear(), db.moodLogs.clear(),
        ]);

        if (profile) await db.userProfile.put({ ...profile, id: userId });
        if (lifeLog.length) await db.lifeLogs.bulkPut(lifeLog);
        if (bucketList.length) await db.bucketList.bulkPut(bucketList);
        if (strategies.length) await db.strategies.bulkPut(strategies);
        if (companions.length) await db.companions.bulkPut(companions);
        if (experiments.length) await db.experiments.bulkPut(experiments);
        if (legacies.length) await db.legacies.bulkPut(legacies);
        if (counterItems.length) await db.counterItems.bulkPut(counterItems);
        if (counterLogs.length) await db.counterLogs.bulkPut(counterLogs);
        if (growthLogs.length) await db.growthLogs.bulkPut(growthLogs);
        if (familyMembers.length) await db.familyMembers.bulkPut(familyMembers);
        if (moodLogs.length) await db.moodLogs.bulkPut(moodLogs);
        if (customEmotions) await db.appSettings.put({ id: "customEmotions", value: customEmotions });
        if (truthFields) await db.appSettings.put({ id: "truthFields", value: truthFields });
        if (favorites) {
          await db.favorites.clear();
          if (favorites.length) await db.favorites.bulkPut(favorites);
        }
        if (favoriteGenres) await db.appSettings.put({ id: "favoriteGenres", value: favoriteGenres });
        if (favoriteInsights) await db.appSettings.put({ id: "favoriteInsights", value: favoriteInsights });
        if (annualEvents) await db.appSettings.put({ id: "annualEvents", value: annualEvents });
        if (todos) await db.appSettings.put({ id: "todos", value: todos });
        if (diary) {
          await db.diary.clear();
          if (diary.length) await db.diary.bulkPut(diary);
        }
      },
    );
  }
}
