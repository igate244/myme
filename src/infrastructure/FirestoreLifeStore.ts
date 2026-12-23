// src/infrastructure/FirestoreLifeStore.ts
//
// LifeStore を Firestore（クラウド）で実装したもの（2026-12-19〜）。
// 置き場所：users/{uid}/{表の名前}/{id}。プロフィールと設定は users/{uid}/settings/{名前}。
//   * 表の名前は端末内 DB（Dexie）と同じ。からだ（health・room・bodyRatings）とはぶつからない
//   * ルール（firestore.rules）で持ち主のアカウントだけが読み書きできる
// 読み込みは端末内 DB と同じく normalizeXxx() を通す。
// 書き込みは端末の控えにすぐ入るので、電波が無いときは届くのを待たずに先へ進む（つながったら送られる）。

import { normalizeReadBook, type ReadBook } from "../domain/readingLog";
import { normalizeSelfAskRecord, sortSelfAsk, type SelfAskRecord } from "../domain/selfAsk";
import { normalizePeopleBook, type PeopleBook } from "../domain/people";
import { normalizeMonthPlan, type MonthPlan } from "../domain/monthPlan";
import { normalizeInputs, type DailyInputs } from "../domain/dailyInput";
import { normalizeIndexItem, type DiaryIndex } from "../domain/diaryIndex";
import { normalizeSelfQA, type SelfQA } from "../domain/selfQA";
import { normalizeSelfBook, type SelfBook } from "../domain/selfBook";
import { attachPhotos, byMonth, mergeImport } from "../domain/diary";
import { normalizeStyle, type DiaryStyle } from "../domain/aiDiary";
import { newId as uuidv4 } from "../utils/id";
import { loadAuth, loadFirestore } from "./firebaseClient";
import { parseBackup, type ParsedBackup } from "../domain/backup";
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

/* eslint-disable @typescript-eslint/no-explicit-any */

/** クラウドに置く表。バックアップの項目名との対応 */
export const CLOUD_COLLECTIONS = [
  ["lifeLogs", "lifeLog"],
  ["bucketList", "bucketList"],
  ["strategies", "strategies"],
  ["companions", "companions"],
  ["experiments", "experiments"],
  ["legacies", "legacies"],
  ["counterItems", "counterItems"],
  ["counterLogs", "counterLogs"],
  ["growthLogs", "growthLogs"],
  ["familyMembers", "familyMembers"],
  ["moodLogs", "moodLogs"],
  ["favorites", "favorites"],
  /** 日記は月ごとに1文書（{ entries: DiaryEntry[] }、id は YYYY-MM）。読み込みの回数を少なくするため */
  ["diaryMonths", "diary"],
] as const;

export type CloudCollection = (typeof CLOUD_COLLECTIONS)[number][0];

const SETTINGS = "settings";

const byDateDesc = (a: { date: string; createdAt: number }, b: { date: string; createdAt: number }): number =>
  b.date.localeCompare(a.date) || b.createdAt - a.createdAt;

const isNotNull = <T>(value: T | null): value is T => value !== null;

/** 書き込みの完了（サーバーに届く）を少しだけ待つ。電波が無いと届くまで終わらないので、待ちすぎない */
const settle = async (write: Promise<unknown>): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), 2500);
  });
  write.catch((e: unknown) => console.error("クラウドへの書き込みに失敗しました", e));
  try {
    await Promise.race([write, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

export class FirestoreLifeStore implements LifeStore {
  private async ctx(): Promise<{ db: any; mod: any; uid: string }> {
    const { auth } = await loadAuth();
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error("ログインが確認できません");
    const { db, mod } = await loadFirestore();
    return { db, mod, uid };
  }

  private async rows(name: CloudCollection): Promise<unknown[]> {
    const { db, mod, uid } = await this.ctx();
    const snap = await mod.getDocs(mod.collection(db, "users", uid, name));
    return snap.docs.map((d: any) => d.data());
  }

  private async getOne(name: CloudCollection, id: string): Promise<unknown | null> {
    const { db, mod, uid } = await this.ctx();
    const snap = await mod.getDoc(mod.doc(db, "users", uid, name, id));
    return snap.exists() ? snap.data() : null;
  }

  private async put(name: CloudCollection, id: string, value: object): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    await settle(mod.setDoc(mod.doc(db, "users", uid, name, id), value));
  }

  private async remove(name: CloudCollection, id: string): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    await settle(mod.deleteDoc(mod.doc(db, "users", uid, name, id)));
  }

  private async getSetting(key: string): Promise<unknown> {
    const { db, mod, uid } = await this.ctx();
    const snap = await mod.getDoc(mod.doc(db, "users", uid, SETTINGS, key));
    return snap.exists() ? snap.data()?.value : undefined;
  }

  private async putSetting(key: string, value: unknown): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    await settle(mod.setDoc(mod.doc(db, "users", uid, SETTINGS, key), { value }));
  }

  /* ---------------------------------------------------------- プロフィール */

  async getUserProfile(userId: string): Promise<UserProfile | null> {
    const value = await this.getSetting("profile");
    return value ? normalizeUserProfile(value, userId) : null;
  }

  async saveUserProfile(userId: string, input: UserProfileInput): Promise<UserProfile> {
    const existing = await this.getUserProfile(userId);
    const now = new Date().toISOString();
    const profile: UserProfile = { ...input, id: userId, createdAt: existing?.createdAt ?? now, updatedAt: now };
    await this.putSetting("profile", profile);
    return profile;
  }

  /* ------------------------------------------------------------ ライフログ */

  async getLifeLogs(userId: string): Promise<LifeLog[]> {
    return (await this.rows("lifeLogs")).map((r) => normalizeLifeLog(r, userId)).sort(byDateDesc);
  }

  async addLifeLog(userId: string, input: LifeLogInput): Promise<LifeLog> {
    const log: LifeLog = { id: uuidv4(), userId, date: input.date, title: input.title, detail: input.detail, tags: input.tags, people: input.people, createdAt: Date.now() };
    await this.put("lifeLogs", log.id, log);
    return log;
  }

  async updateLifeLog(userId: string, itemId: string, input: LifeLogInput): Promise<LifeLog> {
    const existing = await this.getOne("lifeLogs", itemId);
    if (!existing) throw new Error("記録が見つかりませんでした");
    const updated: LifeLog = { ...normalizeLifeLog(existing, userId), ...input };
    await this.put("lifeLogs", itemId, updated);
    return updated;
  }

  async deleteLifeLog(_userId: string, itemId: string): Promise<void> {
    await this.remove("lifeLogs", itemId);
  }

  /* ---------------------------------------------------------- やりたいこと */

  async getBucketList(userId: string): Promise<BucketItem[]> {
    return (await this.rows("bucketList")).map((r) => normalizeBucketItem(r, userId));
  }

  async addBucketItem(userId: string, input: BucketItemInput): Promise<BucketItem> {
    const item: BucketItem = { ...input, id: uuidv4(), userId, createdAt: Date.now() };
    await this.put("bucketList", item.id, item);
    return item;
  }

  async updateBucketItem(userId: string, itemId: string, input: BucketItemInput): Promise<BucketItem> {
    const existing = await this.getOne("bucketList", itemId);
    if (!existing) throw new Error("見つかりませんでした");
    const updated: BucketItem = { ...normalizeBucketItem(existing, userId), ...input };
    await this.put("bucketList", itemId, updated);
    return updated;
  }

  async deleteBucketItem(_userId: string, itemId: string): Promise<void> {
    await this.remove("bucketList", itemId);
  }

  /* ---------------------------------------------------------- 真理図鑑・名言 */

  async getStrategies(userId: string): Promise<StrategyItem[]> {
    return (await this.rows("strategies")).map((r) => normalizeStrategyItem(r, userId));
  }

  async addStrategyItem(userId: string, input: StrategyItemInput): Promise<StrategyItem> {
    const item: StrategyItem = { ...input, id: uuidv4(), userId, createdAt: new Date().toISOString() };
    await this.put("strategies", item.id, item);
    return item;
  }

  async updateStrategyItem(userId: string, itemId: string, input: StrategyItemInput): Promise<StrategyItem> {
    const existing = await this.getOne("strategies", itemId);
    if (!existing) throw new Error("項目が見つかりませんでした");
    const updated: StrategyItem = { ...normalizeStrategyItem(existing, userId), ...input };
    await this.put("strategies", itemId, updated);
    return updated;
  }

  async deleteStrategyItem(_userId: string, itemId: string): Promise<void> {
    await this.remove("strategies", itemId);
  }

  /* ------------------------------------------------- 気持ちの記録・設定 */

  async getMoodLogs(): Promise<MoodLog[]> {
    return (await this.rows("moodLogs"))
      .map(normalizeMoodLog)
      .filter(isNotNull)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }

  async saveMoodLog(log: MoodLog): Promise<void> {
    await this.put("moodLogs", log.id, log);
  }

  async deleteMoodLog(id: string): Promise<void> {
    await this.remove("moodLogs", id);
  }

  async getCustomEmotions(): Promise<Emotion[]> {
    return normalizeCustomEmotions(await this.getSetting("customEmotions"));
  }

  async saveCustomEmotions(emotions: Emotion[]): Promise<void> {
    await this.putSetting("customEmotions", emotions);
  }

  async getTruthFields(): Promise<TruthField[]> {
    return normalizeTruthFields(await this.getSetting("truthFields"));
  }

  async saveTruthFields(fields: TruthField[]): Promise<void> {
    await this.putSetting("truthFields", fields);
  }

  async getSelfReviewedAt(): Promise<string | undefined> {
    const v = await this.getSetting("selfReviewedAt");
    return typeof v === "string" ? v : undefined;
  }

  async saveSelfReviewedAt(date: string): Promise<void> {
    await this.putSetting("selfReviewedAt", date);
  }

  /* ------------------------------------------------------------ 人物図鑑 */

  async getCompanions(userId: string): Promise<Companion[]> {
    return (await this.rows("companions")).map((r) => normalizeCompanion(r, userId));
  }

  async addCompanion(userId: string, input: CompanionInput): Promise<Companion> {
    const c: Companion = { ...input, id: uuidv4(), userId, createdAt: Date.now() };
    await this.put("companions", c.id, c);
    return c;
  }

  async updateCompanion(userId: string, itemId: string, input: CompanionInput): Promise<Companion> {
    const existing = await this.getOne("companions", itemId);
    if (!existing) throw new Error("人物が見つかりませんでした");
    const updated: Companion = { ...normalizeCompanion(existing, userId), ...input };
    await this.put("companions", itemId, updated);
    return updated;
  }

  async deleteCompanion(_userId: string, itemId: string): Promise<void> {
    await this.remove("companions", itemId);
  }

  /* -------------------------------------------------------------- 遺すもの */

  async getLegacies(userId: string): Promise<LegacyItem[]> {
    return (await this.rows("legacies")).map((r) => normalizeLegacyItem(r, userId));
  }

  async addLegacyItem(userId: string, input: LegacyItemInput): Promise<LegacyItem> {
    const item: LegacyItem = { ...input, id: uuidv4(), userId, createdAt: Date.now() };
    await this.put("legacies", item.id, item);
    return item;
  }

  async updateLegacyItem(userId: string, itemId: string, input: LegacyItemInput): Promise<LegacyItem> {
    const existing = await this.getOne("legacies", itemId);
    if (!existing) throw new Error("手紙が見つかりませんでした");
    const updated: LegacyItem = { ...normalizeLegacyItem(existing, userId), ...input };
    await this.put("legacies", itemId, updated);
    return updated;
  }

  async deleteLegacyItem(_userId: string, itemId: string): Promise<void> {
    await this.remove("legacies", itemId);
  }

  /* ------------------------------------------------------------ カウンター（画面からは外している） */

  async getCounterItems(userId: string): Promise<CounterItem[]> {
    return (await this.rows("counterItems"))
      .map((r, i) => normalizeCounterItem(r, userId, i))
      .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
  }

  async addCounterItem(userId: string, input: CounterItemInput): Promise<CounterItem> {
    const count = (await this.rows("counterItems")).length;
    const item: CounterItem = { ...input, id: uuidv4(), userId, order: count, createdAt: Date.now() };
    await this.put("counterItems", item.id, item);
    return item;
  }

  async updateCounterItem(userId: string, itemId: string, input: CounterItemInput): Promise<CounterItem> {
    const existing = await this.getOne("counterItems", itemId);
    if (!existing) throw new Error("項目が見つかりませんでした");
    const updated: CounterItem = { ...normalizeCounterItem(existing, userId), ...input };
    await this.put("counterItems", itemId, updated);
    return updated;
  }

  async updateCounterOrder(userId: string, orderedIds: string[]): Promise<void> {
    const items = await this.getCounterItems(userId);
    for (let index = 0; index < orderedIds.length; index++) {
      const item = items.find((i) => i.id === orderedIds[index]);
      if (item) await this.put("counterItems", item.id, { ...item, order: index });
    }
  }

  async deleteCounterItem(_userId: string, itemId: string): Promise<void> {
    const logs = await this.logsFor(itemId);
    for (const log of logs) await this.remove("counterLogs", String(log.id));
    await this.remove("counterItems", itemId);
  }

  private async allCounterLogs(): Promise<CounterLog[]> {
    return (await this.rows("counterLogs")).map(normalizeCounterLog).filter(isNotNull);
  }

  private async logsFor(itemId: string): Promise<CounterLog[]> {
    return (await this.allCounterLogs())
      .filter((l) => l.itemId === itemId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  }

  async getCounterLogs(_userId: string, itemId: string): Promise<CounterLog[]> {
    return this.logsFor(itemId);
  }

  async getAllCounterLogs(userId: string): Promise<Record<string, CounterLog[]>> {
    const items = await this.getCounterItems(userId);
    const grouped: Record<string, CounterLog[]> = {};
    for (const item of items) grouped[item.id] = [];
    for (const log of await this.allCounterLogs()) if (grouped[log.itemId]) grouped[log.itemId].push(log);
    for (const logs of Object.values(grouped)) logs.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    return grouped;
  }

  /** 端末内 DB の自動採番の代わり（時刻＋乱数で重ならない数） */
  private newLogId(): number {
    return Date.now() * 1000 + Math.floor(Math.random() * 1000);
  }

  async addCounterLog(_userId: string, itemId: string, date: string, value = 1): Promise<CounterLog[]> {
    const log: CounterLog = { id: this.newLogId(), itemId, date, value, createdAt: Date.now() };
    await this.put("counterLogs", String(log.id), log);
    return this.logsFor(itemId);
  }

  async setCounterLogValue(_userId: string, itemId: string, date: string, value: number): Promise<CounterLog[]> {
    for (const log of (await this.logsFor(itemId)).filter((l) => l.date === date)) await this.remove("counterLogs", String(log.id));
    if (value > 0) {
      const log: CounterLog = { id: this.newLogId(), itemId, date, value, createdAt: Date.now() };
      await this.put("counterLogs", String(log.id), log);
    }
    return this.logsFor(itemId);
  }

  async removeCounterLog(_userId: string, itemId: string, date: string): Promise<CounterLog[]> {
    const sameDay = (await this.logsFor(itemId)).filter((l) => l.date === date).sort((a, b) => a.id - b.id);
    const last = sameDay[sameDay.length - 1];
    if (last) await this.remove("counterLogs", String(last.id));
    return this.logsFor(itemId);
  }

  /* -------------------------------------------------------------- 子どもの記録 */

  async getGrowthLogs(childId?: string): Promise<GrowthLog[]> {
    return (await this.rows("growthLogs"))
      .map(normalizeGrowthLog)
      .filter((l) => !childId || l.childId === childId)
      .sort(byDateDesc);
  }

  async saveGrowthLog(log: GrowthLog): Promise<void> {
    await this.put("growthLogs", log.id, log);
  }

  async deleteGrowthLog(id: string): Promise<void> {
    await this.remove("growthLogs", id);
  }

  async getFamilyMembers(): Promise<FamilyMember[]> {
    return (await this.rows("familyMembers")).map((r, i) => normalizeFamilyMember(r, i)).sort((a, b) => a.order - b.order);
  }

  async saveFamilyMember(member: FamilyMember): Promise<void> {
    await this.put("familyMembers", member.id, member);
  }

  async deleteFamilyMember(id: string): Promise<void> {
    await this.remove("familyMembers", id);
  }

  /* ------------------------------------------------------------ 好きなもの */

  async getFavorites(userId: string): Promise<FavoriteItem[]> {
    return (await this.rows("favorites")).map((r) => normalizeFavoriteItem(r, userId)).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async addFavorite(userId: string, input: FavoriteItemInput): Promise<FavoriteItem> {
    const now = Date.now();
    const item: FavoriteItem = { ...input, id: uuidv4(), userId, createdAt: now, updatedAt: now };
    await this.put("favorites", item.id, item);
    return item;
  }

  async updateFavorite(userId: string, itemId: string, input: FavoriteItemInput): Promise<FavoriteItem> {
    const existing = await this.getOne("favorites", itemId);
    if (!existing) throw new Error("見つかりませんでした");
    const updated: FavoriteItem = { ...normalizeFavoriteItem(existing, userId), ...input, updatedAt: Date.now() };
    await this.put("favorites", itemId, updated);
    return updated;
  }

  async deleteFavorite(_userId: string, itemId: string): Promise<void> {
    await this.remove("favorites", itemId);
  }

  async getFavoriteGenres(): Promise<FavoriteGenre[]> {
    return normalizeFavoriteGenres(await this.getSetting("favoriteGenres"));
  }

  async saveFavoriteGenres(genres: FavoriteGenre[]): Promise<void> {
    await this.putSetting("favoriteGenres", genres);
  }

  async getFavoriteInsights(): Promise<FavoriteInsight[]> {
    return normalizeFavoriteInsights(await this.getSetting("favoriteInsights"));
  }

  async saveFavoriteInsights(insights: FavoriteInsight[]): Promise<void> {
    await this.putSetting("favoriteInsights", insights);
  }

  async getAnnualEvents(): Promise<AnnualEvent[]> {
    return normalizeAnnualEvents(await this.getSetting("annualEvents"));
  }

  async saveAnnualEvents(events: AnnualEvent[]): Promise<void> {
    await this.putSetting("annualEvents", events);
  }

  /* ------------------------------------------------------------ 日記（月ごと） */

  async getDiary(): Promise<DiaryEntry[]> {
    const months = await this.rows("diaryMonths");
    const list: DiaryEntry[] = [];
    for (const m of months) {
      const entries = (m as { entries?: unknown }).entries;
      if (Array.isArray(entries)) for (const e of entries) {
        const n = normalizeDiaryEntry(e);
        if (n) list.push(n);
      }
    }
    return list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }

  /** その月の文書を読んで1件だけ差し替える（電波が無くても書けるよう、まとめ書きの仕組みは使わない） */
  private async changeMonth(month: string, change: (list: DiaryEntry[]) => DiaryEntry[]): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    const ref = mod.doc(db, "users", uid, "diaryMonths", month);
    const snap = await mod.getDoc(ref);
    const raw = snap.exists() ? snap.data()?.entries : [];
    const list = (Array.isArray(raw) ? raw : []).map(normalizeDiaryEntry).filter(isNotNull);
    const next = change(list);
    await settle(next.length === 0 ? mod.deleteDoc(ref) : mod.setDoc(ref, { entries: next }));
  }

  async saveDiaryEntry(entry: DiaryEntry, previousDate?: string): Promise<void> {
    // 日付を別の月に変えたときは前の月からも消す
    if (previousDate && previousDate.slice(0, 7) !== entry.date.slice(0, 7)) {
      await this.changeMonth(previousDate.slice(0, 7), (list) => list.filter((e) => e.id !== entry.id));
    }
    await this.changeMonth(entry.date.slice(0, 7), (list) => [...list.filter((e) => e.id !== entry.id), entry]);
  }

  async deleteDiaryEntry(entry: DiaryEntry): Promise<void> {
    await this.changeMonth(entry.date.slice(0, 7), (list) => list.filter((e) => e.id !== entry.id));
  }

  async importDiary(entries: DiaryEntry[]): Promise<{ added: number; updated: number; kept: number }> {
    const current = await this.getDiary();
    const result = mergeImport(current, entries);
    const touched = new Set(entries.map((e) => e.date.slice(0, 7)));
    const months = byMonth(result.next);
    const { db, mod, uid } = await this.ctx();
    const list = [...touched];
    for (let i = 0; i < list.length; i += 300) {
      const batch = mod.writeBatch(db);
      for (const month of list.slice(i, i + 300)) {
        batch.set(mod.doc(db, "users", uid, "diaryMonths", month), { entries: months.get(month) ?? [] });
      }
      await batch.commit();
    }
    return { added: result.added, updated: result.updated, kept: result.kept };
  }

  async attachDiaryPhotos(byDate: Map<string, string[]>): Promise<number> {
    const { db, mod, uid } = await this.ctx();
    const months = new Map<string, string[]>();
    for (const date of byDate.keys()) months.set(date.slice(0, 7), [...(months.get(date.slice(0, 7)) ?? []), date]);
    const now = Date.now();
    let changed = 0;
    const writes: Array<{ month: string; entries: DiaryEntry[] }> = [];
    for (const [month, dates] of months) {
      // 月の文書をその場で読み直してから足す（ほかで直した日記を古い内容で上書きしない）
      const snap = await mod.getDoc(mod.doc(db, "users", uid, "diaryMonths", month));
      const raw = snap.exists() ? snap.data()?.entries : [];
      let list = (Array.isArray(raw) ? raw : []).map(normalizeDiaryEntry).filter(isNotNull);
      let touched = false;
      for (const date of dates) {
        const next = attachPhotos(list, date, byDate.get(date) ?? [], now);
        if (!next) continue;
        list = [...list.filter((e) => e.id !== next.id), next];
        touched = true;
        changed += 1;
      }
      if (touched) writes.push({ month, entries: list });
    }
    for (let i = 0; i < writes.length; i += 300) {
      const batch = mod.writeBatch(db);
      for (const w of writes.slice(i, i + 300)) batch.set(mod.doc(db, "users", uid, "diaryMonths", w.month), { entries: w.entries });
      await batch.commit();
    }
    return changed;
  }

  async getGeminiKey(): Promise<string> {
    const v = await this.getSetting("geminiKey");
    return typeof v === "string" ? v : "";
  }

  async saveGeminiKey(key: string): Promise<void> {
    await this.putSetting("geminiKey", key);
  }

  async getGeminiWords(): Promise<string[]> {
    const v = await this.getSetting("geminiWords");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  }

  async saveGeminiWords(words: string[]): Promise<void> {
    await this.putSetting("geminiWords", words);
  }

  async getDailyInputs(): Promise<DailyInputs> {
    return normalizeInputs(await this.getSetting("dailyInputs"));
  }

  async saveDailyInput(date: string, text: string | null): Promise<void> {
    const cur = normalizeInputs(await this.getSetting("dailyInputs"));
    if (text && text.trim()) cur[date] = text.trim();
    else delete cur[date];
    await this.putSetting("dailyInputs", cur);
  }

  async getDiaryIndex(): Promise<DiaryIndex> {
    const { db, mod, uid } = await this.ctx();
    const snap = await mod.getDocs(mod.collection(db, "users", uid, "diaryIndex"));
    const out: DiaryIndex = {};
    for (const d of snap.docs) {
      const items = (d.data() as { items?: Record<string, unknown> }).items ?? {};
      for (const [id, raw] of Object.entries(items)) {
        const it = normalizeIndexItem(raw);
        if (it) out[id] = it;
      }
    }
    return out;
  }

  async saveDiaryIndex(items: DiaryIndex): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    const byMonth = new Map<string, DiaryIndex>();
    for (const [id, it] of Object.entries(items)) {
      const m = it.d.slice(0, 7);
      byMonth.set(m, { ...(byMonth.get(m) ?? {}), [id]: JSON.parse(JSON.stringify(it)) });
    }
    for (const [m, part] of byMonth) {
      // merge: true で、その月のほかの日の要約は残す
      await settle(mod.setDoc(mod.doc(db, "users", uid, "diaryIndex", m), { items: part }, { merge: true }));
    }
  }

  async removeDiaryIndex(id: string, date: string): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    try {
      await settle(mod.updateDoc(mod.doc(db, "users", uid, "diaryIndex", date.slice(0, 7)), { [`items.${id}`]: mod.deleteField() }));
    } catch {
      /* その月の要約がまだなければ何もしない */
    }
  }

  async getReadingLog(): Promise<{ books: ReadBook[]; importedAt?: string }> {
    const { db, mod, uid } = await this.ctx();
    const [snap, meta] = await Promise.all([mod.getDocs(mod.collection(db, "users", uid, "readingLog")), this.getSetting("readingLogMeta")]);
    const books = snap.docs.map((d: any) => normalizeReadBook(d.data())).filter((b: ReadBook | null): b is ReadBook => b !== null);
    const at = (meta as { importedAt?: unknown } | null)?.importedAt;
    return { books, importedAt: typeof at === "string" ? at : undefined };
  }

  async saveReadingLog(books: ReadBook[], importedAt: string): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    const col = mod.collection(db, "users", uid, "readingLog");
    const old = await mod.getDocs(col);
    const keep = new Set(books.map((b) => b.id));
    const ops: Array<(b: any) => void> = [];
    for (const d of old.docs) if (!keep.has(d.id)) ops.push((b) => b.delete(d.ref));
    for (const book of books) ops.push((b) => b.set(mod.doc(db, "users", uid, "readingLog", book.id), JSON.parse(JSON.stringify(book))));
    for (let i = 0; i < ops.length; i += 400) {
      const batch = mod.writeBatch(db);
      for (const op of ops.slice(i, i + 400)) op(batch);
      await batch.commit();
    }
    await this.putSetting("readingLogMeta", { importedAt, count: books.length });
  }

  async getSelfAskLog(): Promise<SelfAskRecord[]> {
    const { db, mod, uid } = await this.ctx();
    const snap = await mod.getDocs(mod.collection(db, "users", uid, "selfAsk"));
    return sortSelfAsk(snap.docs.map((d: any) => normalizeSelfAskRecord({ ...d.data(), id: d.id })).filter((r: SelfAskRecord | null): r is SelfAskRecord => r !== null));
  }

  async saveSelfAskRecord(r: SelfAskRecord): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    await settle(mod.setDoc(mod.doc(db, "users", uid, "selfAsk", r.id), JSON.parse(JSON.stringify(r))));
  }

  async deleteSelfAskRecord(id: string): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    await settle(mod.deleteDoc(mod.doc(db, "users", uid, "selfAsk", id)));
  }

  async getDriveLink(kind: "reading" | "zukan"): Promise<DriveLink | null> {
    const v = await this.getSetting(`driveLink_${kind}`) as Record<string, unknown> | null | undefined;
    return v && typeof v.id === "string" && typeof v.name === "string" ? (v as unknown as DriveLink) : null;
  }

  async saveDriveLink(kind: "reading" | "zukan", link: DriveLink | null): Promise<void> {
    await this.putSetting(`driveLink_${kind}`, link ? JSON.parse(JSON.stringify(link)) : null);
  }

  async getServerBackup(): Promise<{ config: ServerBackupConfig | null; last: ServerBackupLast | null }> {
    const [c, l] = await Promise.all([this.getSetting("serverBackup"), this.getSetting("serverBackupLast")]);
    const config = c && typeof c === "object" && typeof (c as ServerBackupConfig).backupFileId === "string" ? (c as ServerBackupConfig) : null;
    const last = l && typeof l === "object" && typeof (l as ServerBackupLast).at === "string" ? (l as ServerBackupLast) : null;
    return { config, last };
  }

  async saveServerBackup(config: ServerBackupConfig | null): Promise<void> {
    await this.putSetting("serverBackup", config ? JSON.parse(JSON.stringify(config)) : null);
  }

  async getPeople(): Promise<PeopleBook> {
    return normalizePeopleBook(await this.getSetting("people"));
  }

  async savePeople(book: PeopleBook): Promise<void> {
    await this.putSetting("people", JSON.parse(JSON.stringify(book)));
  }

  async getMonthPlan(): Promise<MonthPlan | null> {
    return normalizeMonthPlan(await this.getSetting("monthPlan"));
  }

  async saveMonthPlan(plan: MonthPlan): Promise<void> {
    await this.putSetting("monthPlan", JSON.parse(JSON.stringify(plan)));
  }

  async getSelfQA(): Promise<SelfQA> {
    return normalizeSelfQA(await this.getSetting("selfQA"));
  }

  async saveSelfQA(qa: SelfQA): Promise<void> {
    await this.putSetting("selfQA", JSON.parse(JSON.stringify(qa)));
  }

  async getSelfBook(): Promise<SelfBook> {
    return normalizeSelfBook(await this.getSetting("selfBook"));
  }

  async saveSelfBook(book: SelfBook): Promise<void> {
    await this.putSetting("selfBook", JSON.parse(JSON.stringify(book)));
  }

  async getGeminiStyle(): Promise<DiaryStyle | null> {
    return normalizeStyle(await this.getSetting("geminiStyle"));
  }

  async saveGeminiStyle(style: DiaryStyle | null): Promise<void> {
    await this.putSetting("geminiStyle", style);
  }

  async getPhotoThumb(id: string): Promise<string | null> {
    const { db, mod, uid } = await this.ctx();
    const snap = await mod.getDoc(mod.doc(db, "users", uid, "photoThumbs", id));
    const data = snap.exists() ? snap.data()?.data : null;
    return typeof data === "string" ? data : null;
  }

  async savePhotoThumb(id: string, dataUrl: string): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    await settle(mod.setDoc(mod.doc(db, "users", uid, "photoThumbs", id), { data: dataUrl }));
  }

  async getTodos(): Promise<TodoItem[]> {
    return normalizeTodos(await this.getSetting("todos"));
  }

  async saveTodos(todos: TodoItem[]): Promise<void> {
    await this.putSetting("todos", todos);
  }

  /* ---------------------------------------------------- バックアップ入出力 */

  async exportAllData(userId: string): Promise<ExportedData> {
    const [profile, lifeLog, bucketList, strategies, companions, experimentRows, legacies, counterItems, counterLogs, growthLogs, familyMembers] =
      await Promise.all([
        this.getUserProfile(userId),
        this.getLifeLogs(userId),
        this.getBucketList(userId),
        this.getStrategies(userId),
        this.getCompanions(userId),
        this.rows("experiments"),
        this.getLegacies(userId),
        this.getCounterItems(userId),
        this.allCounterLogs(),
        this.getGrowthLogs(),
        this.getFamilyMembers(),
      ]);
    const [moodLogs, customEmotions, truthFields, favorites, favoriteGenres, favoriteInsights, annualEvents, todos, diary] = await Promise.all([
      this.getMoodLogs(),
      this.getCustomEmotions(),
      this.getTruthFields(),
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
      experiments: experimentRows.map((r) => normalizeExperiment(r, userId)),
      legacies,
      counterItems,
      counterLogs,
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

  /** バックアップの中身でクラウドの記録を置き換える。サーバーに届くまで待つ（電波が要る） */
  async importData(userId: string, data: unknown): Promise<void> {
    await this.replaceAll(parseBackup(userId, data));
  }

  async replaceAll(parsed: ParsedBackup): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    const ops: Array<(batch: any) => void> = [];

    // 今ある分を消す（バックアップに入っていない設定・好きなものは残す）
    const keepWhenMissing: Partial<Record<CloudCollection, boolean>> = { favorites: parsed.favorites === null, diaryMonths: parsed.diary === null };
    for (const [name] of CLOUD_COLLECTIONS) {
      if (keepWhenMissing[name]) continue;
      const snap = await mod.getDocsFromServer(mod.collection(db, "users", uid, name));
      for (const d of snap.docs) ops.push((b) => b.delete(d.ref));
    }

    const add = (name: CloudCollection, id: string, value: object): void => {
      ops.push((b) => b.set(mod.doc(db, "users", uid, name, id), value));
    };
    const addSetting = (key: string, value: unknown): void => {
      ops.push((b) => b.set(mod.doc(db, "users", uid, SETTINGS, key), { value }));
    };

    if (parsed.profile) addSetting("profile", { ...parsed.profile, id: uid });
    for (const r of parsed.lifeLog) add("lifeLogs", r.id, r);
    for (const r of parsed.bucketList) add("bucketList", r.id, r);
    for (const r of parsed.strategies) add("strategies", r.id, r);
    for (const r of parsed.companions) add("companions", r.id, r);
    for (const r of parsed.experiments) add("experiments", r.id, r);
    for (const r of parsed.legacies) add("legacies", r.id, r);
    for (const r of parsed.counterItems) add("counterItems", r.id, r);
    for (const r of parsed.counterLogs) add("counterLogs", String(r.id), r);
    for (const r of parsed.growthLogs) add("growthLogs", r.id, r);
    for (const r of parsed.familyMembers) add("familyMembers", r.id, r);
    for (const r of parsed.moodLogs) add("moodLogs", r.id, r);
    if (parsed.favorites) for (const r of parsed.favorites) add("favorites", r.id, r);
    if (parsed.diary) for (const [month, entries] of byMonth(parsed.diary)) add("diaryMonths", month, { entries });
    if (parsed.customEmotions) addSetting("customEmotions", parsed.customEmotions);
    if (parsed.truthFields) addSetting("truthFields", parsed.truthFields);
    if (parsed.favoriteGenres) addSetting("favoriteGenres", parsed.favoriteGenres);
    if (parsed.favoriteInsights) addSetting("favoriteInsights", parsed.favoriteInsights);
    if (parsed.annualEvents) addSetting("annualEvents", parsed.annualEvents);
    if (parsed.todos) addSetting("todos", parsed.todos);

    // Firestore の 1 回のまとめ書きは 500 件まで
    for (let i = 0; i < ops.length; i += 400) {
      const batch = mod.writeBatch(db);
      for (const op of ops.slice(i, i + 400)) op(batch);
      await batch.commit();
    }
  }

  /** サーバーにある件数を数える（移しかえの確認用。端末の控えではなくサーバーに聞く） */
  async countOnServer(): Promise<Record<CloudCollection, number> & { settings: string[] }> {
    const { db, mod, uid } = await this.ctx();
    const result: Record<string, unknown> = {};
    for (const [name] of CLOUD_COLLECTIONS) {
      const snap = await mod.getDocsFromServer(mod.collection(db, "users", uid, name));
      result[name] = snap.size;
    }
    const settingsSnap = await mod.getDocsFromServer(mod.collection(db, "users", uid, SETTINGS));
    result.settings = settingsSnap.docs.map((d: any) => String(d.id));
    return result as Record<CloudCollection, number> & { settings: string[] };
  }
}

