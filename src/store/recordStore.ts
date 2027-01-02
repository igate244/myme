// src/store/recordStore.ts — 記録の読み書きの窓口（1つだけ）
//
// 画面はここだけを使う。保存先がクラウドか端末かは backend が受け持つので、同じ処理を2回書かない。
// 読む：get（読めるまで待つ）／peek（手元の写しをその場で）／画面では useLive
// 書く：「今の中身から次の中身をつくる」形で渡す。一覧を丸ごと渡して上書きする口は作らない（記録が消えるもとになる）
import { normalizeShopMemo, type ShopMemo } from "../domain/shopMemo";
import { normalizeSleepGoal, type SleepGoal } from "../domain/sleepScore";
import { normalizeWork, type Work } from "../domain/growth";
import { normalizeGrowthShare, type GrowthShare, type VideoLook, type WorkWord } from "../domain/growthShare";
import { normalizePhoneSkip, setKind, type AppKind } from "../domain/appKind";
import { normalizeDayMarks } from "../domain/dayRating";
import { normalizePastState } from "../domain/pastGrowth";
import { normalizeDayGoals, type DayGoals } from "../domain/dayGoals";
import { normalizeSwitches, packSwitches, type DaySwitches } from "../domain/switches";
import { backupOps, exportFrom, parseBackup, type ParsedBackup } from "../domain/backup";
import type { DiaryStyle } from "../domain/aiDiary";
import { normalizeInputs } from "../domain/dailyInput";
import { attachPhotos, byMonth, mergeImport } from "../domain/diary";
import type { DiaryIndex } from "../domain/diaryIndex";
import type { DriveLink, ServerBackupConfig, ServerBackupLast } from "../domain/LifeStore";
import { moneyByMonth, planImport, type MoneyFile, type MoneyPlan } from "../domain/money";
import { mergeBalance, normalizeBalance, packBalance, unpackBalance, type Balance } from "../domain/moneyBalance";
import { normalizeAnchors, type Anchors } from "../domain/moneyBank";
import { normalizeEvents, normalizeMarks, normalizeYears, type MoneyEvent, type MoneyMarks } from "../domain/moneyInsight";
import type { MonthPlan } from "../domain/monthPlan";
import { normalizePeopleBook, type PeopleBook } from "../domain/people";
import type { ReadBook } from "../domain/readingLog";
import type { SelfAskRecord } from "../domain/selfAsk";
import { normalizeLikes, type LikesBook } from "../domain/likes";
import { normalizeSelfQA, type SelfQA } from "../domain/selfQA";
import {
  normalizeAnnualEvents, normalizeBucketItem, normalizeFavoriteGenres, normalizeFavoriteInsights, normalizeFavoriteItem, normalizeGrowthLog, normalizeLegacyItem,
  normalizeLifeLog, normalizeStrategyItem, normalizeTodos, normalizeTruthFields, normalizeUserProfile,
  type AnnualEvent, type BucketItem, type BucketItemInput, type DiaryEntry, type ExportedData, type FamilyMember,
  type FavoriteGenre, type FavoriteInsight, type FavoriteItem, type FavoriteItemInput, type GrowthLog, type LegacyItem,
  type LegacyItemInput, type LifeLog, type LifeLogInput, type StrategyItem, type StrategyItemInput, type TodoItem,
  type TruthField, type UserProfile, type UserProfileInput,
} from "../domain/models";
import { newId } from "../utils/id";
import type { Backend } from "./backend";
import { depRefs, diaryQ, entriesOf, moneyRowsOf, serverBackupQ, type Query, type Source } from "./queries";
import { same, TABLES, type BatchOp, type Change, type Doc, type Rows, type Table } from "./tables";

type Owned = "lifeLogs" | "bucketList" | "strategies" | "legacies" | "favorites";
const doc = (v: object): Doc => v as Doc;
const monthOf = (date: string): string => date.slice(0, 7);

export class RecordStore {
  readonly backend: Backend;
  private uid = "";
  private memo = new Map<Query<unknown>, { refs: unknown[]; value: unknown }>();

  constructor(backend: Backend) {
    this.backend = backend;
  }

  start(uid: string): void {
    if (this.uid === uid) return;
    this.uid = uid;
    this.memo.clear();
    this.backend.start(uid);
  }

  /* ------------------------------------------------------------ 読む */

  /** よく使う表を先に読み始めておく */
  warmUp(): void {
    for (const t of ["settings", "diaryMonths", "lifeLogs", "growthLogs", "works", "familyMembers", "bucketList", "legacies", "readingLog"] as const) this.backend.watch(t);
  }

  /** 手元の写しからその場で読む。まだ読めていなければ undefined */
  peek<T>(q: Query<T>): T | undefined {
    const refs = depRefs(q, (t) => this.backend.rows(t));
    if (!refs) return undefined;
    const old = this.memo.get(q);
    if (old && old.refs.every((r, i) => r === refs[i])) return old.value as T;
    const src: Source = {
      uid: this.uid,
      all: (t) => [...(this.backend.rows(t)?.values() ?? [])],
      setting: (key) => this.backend.rows("settings")?.get(key)?.value,
    };
    const value = q.build(src);
    this.memo.set(q, { refs, value });
    return value;
  }

  /** 読めるまで待って読む */
  async get<T>(q: Query<T>): Promise<T> {
    await Promise.all(q.tables.map((t) => this.backend.ready(t)));
    const v = this.peek(q);
    if (v === undefined) throw new Error("読み込めませんでした");
    return v;
  }

  /** 読み始めて、変わるたびに知らせる */
  subscribe(q: Query<unknown>, listener: () => void): () => void {
    for (const t of q.tables) this.backend.watch(t);
    return this.backend.subscribe((t) => {
      if (q.tables.includes(t)) listener();
    });
  }

  failure(q: Query<unknown>): unknown {
    for (const t of q.tables) {
      const e = this.backend.failure(t);
      if (e) return e;
    }
    return undefined;
  }

  /* ------------------------------------------------------------ 書く（土台） */

  private setting<T>(key: string, read: (raw: unknown) => T, fn: (current: T) => T): Promise<void> {
    return this.backend.change("settings", key, (d) => {
      const now = read(d?.value);
      const next = fn(now);
      return Object.is(next, now) ? d : { value: next };
    });
  }

  private put(table: Table, id: string, value: object): Promise<void> {
    return this.backend.change(table, id, () => doc(value));
  }

  private remove(table: Table, id: string): Promise<void> {
    return this.backend.change(table, id, () => null);
  }

  /** 持ち主の印つきの1件を直す。無くなっていたらエラー */
  private async edit<T extends object>(table: Owned, id: string, read: (raw: unknown, uid: string) => T, input: Partial<T>): Promise<T> {
    let out: T | undefined;
    const fn: Change = (d) => {
      if (!d) throw new Error("見つかりませんでした（ほかで消されたかも）");
      out = { ...read(d, this.uid), ...input };
      return doc(out);
    };
    await this.backend.change(table, id, fn);
    return out as T;
  }

  /* ------------------------------------------------------------ 年表 */

  async addLifeLog(input: LifeLogInput): Promise<LifeLog> {
    const log: LifeLog = { id: newId(), userId: this.uid, date: input.date, title: input.title, detail: input.detail, tags: input.tags, people: input.people, createdAt: Date.now() };
    await this.put("lifeLogs", log.id, log);
    return log;
  }
  updateLifeLog(id: string, input: LifeLogInput): Promise<LifeLog> {
    return this.edit("lifeLogs", id, normalizeLifeLog, input);
  }
  deleteLifeLog(id: string): Promise<void> {
    return this.remove("lifeLogs", id);
  }
  saveGrowthLog(log: GrowthLog): Promise<void> {
    return this.put("growthLogs", log.id, log);
  }
  /** 今の中身に対して直す（直している間に写真が上がっても、上がった写真を消さない）。もう無ければ何もしない */
  editGrowthLog(id: string, fn: (g: GrowthLog) => GrowthLog): Promise<void> {
    return this.backend.change("growthLogs", id, (d) => {
      if (!d) return d;
      const now = normalizeGrowthLog(d);
      const next = fn(now);
      return next === now ? d : doc(next);
    });
  }
  deleteGrowthLog(id: string): Promise<void> {
    return this.remove("growthLogs", id);
  }

  /** 昔の日記から選んだ分を、成長にまとめて入れる。もうあるもの・前に入れたものは書かない（二重にも、直した文の上書きにもならない）。入れた件数を返す */
  async addPastGrowth(logs: GrowthLog[]): Promise<number> {
    const [old, settings] = await Promise.all([this.backend.fetchAll("growthLogs"), this.backend.fetchAll("settings")]);
    const state = normalizePastState(settings.get("pastGrowth")?.value);
    const fresh = logs.filter((g) => !old.has(g.id) && !state.put.includes(g.id));
    if (fresh.length === 0) return 0;
    // 控えを先に書く（途中で切れても、入った分はまとめて取り消せる）
    await this.backend.writeAll([
      { table: "settings", id: "pastGrowth", value: { value: { ...state, put: [...state.put, ...fresh.map((g) => g.id)] } } },
      ...fresh.map((g): BatchOp => ({ table: "growthLogs", id: g.id, value: doc(g) })),
    ]);
    return fresh.length;
  }
  /** まとめて入れた分だけを消して、入れる前に戻す */
  async undoPastGrowth(): Promise<void> {
    const [old, settings] = await Promise.all([this.backend.fetchAll("growthLogs"), this.backend.fetchAll("settings")]);
    const state = normalizePastState(settings.get("pastGrowth")?.value);
    await this.backend.writeAll([
      ...state.put.filter((id) => old.has(id)).map((id): BatchOp => ({ table: "growthLogs", id, value: null })),
      { table: "settings", id: "pastGrowth", value: { value: { put: [], done: false } } },
    ]);
  }
  /** この一覧を終わりにする（もう出ない。入れた記録はそのまま） */
  closePastGrowth(): Promise<void> {
    return this.setting("pastGrowth", normalizePastState, (now) => ({ ...now, done: true }));
  }

  /** 子どもの作品を足す（何点でも。1点ずつの文書なので、途中で切れても入った分は残る） */
  async addWorks(works: Work[]): Promise<void> {
    await Promise.all(works.map((w) => this.put("works", w.id, w)));
  }
  /** 今の中身に対して直す（直している間に写真が上がっても、上がった写真を消さない）。もう無ければ何もしない */
  editWork(id: string, fn: (w: Work) => Work): Promise<void> {
    return this.backend.change("works", id, (d) => {
      const now = d && normalizeWork(d);
      if (!now) return d;
      const next = fn(now);
      return next === now ? d : doc(next);
    });
  }
  /** 記録だけを消す。ドライブの写真は残る */
  deleteWork(id: string): Promise<void> {
    return this.remove("works", id);
  }
  addWorkWord(w: WorkWord): Promise<void> {
    return this.put("workWords", w.id, w);
  }
  deleteWorkWord(id: string): Promise<void> {
    return this.remove("workWords", id);
  }
  changeGrowthShare(fn: (s: GrowthShare) => GrowthShare): Promise<void> {
    return this.setting("growthShare", normalizeGrowthShare, fn);
  }
  /** 家族の写真のための空のファイルを1つ、使えるようにする */
  addWorkSlot(fileId: string): Promise<void> {
    return this.put("workSlots", fileId, { at: Date.now() });
  }
  /** ドライブで開く動画の、見る許しの控え */
  saveVideoLook(fileId: string, look: VideoLook): Promise<void> {
    return this.put("videoLooks", fileId, { id: fileId, ...look });
  }
  dropVideoLook(fileId: string): Promise<void> {
    return this.remove("videoLooks", fileId);
  }
  saveFamilyMember(member: FamilyMember): Promise<void> {
    return this.put("familyMembers", member.id, member);
  }
  deleteFamilyMember(id: string): Promise<void> {
    return this.remove("familyMembers", id);
  }
  changeAnnualEvents(fn: (list: AnnualEvent[]) => AnnualEvent[]): Promise<void> {
    return this.setting("annualEvents", normalizeAnnualEvents, fn);
  }

  /* ------------------------------------------------------------ ToDo・VISION */

  changeTodos(fn: (list: TodoItem[]) => TodoItem[]): Promise<void> {
    return this.setting("todos", normalizeTodos, fn);
  }
  changeShopMemo(fn: (memo: ShopMemo) => ShopMemo): Promise<void> {
    return this.setting("shopMemo", normalizeShopMemo, fn);
  }
  changeSleepGoal(fn: (goal: SleepGoal) => SleepGoal): Promise<void> {
    return this.setting("sleepGoal", normalizeSleepGoal, fn);
  }
  changeDayGoals(fn: (goals: DayGoals) => DayGoals): Promise<void> {
    return this.setting("dayGoals", normalizeDayGoals, fn);
  }
  /** 今日の一日（1〜4）。null で消す。前の5段階（dayRatings）は書きかえない */
  saveDayRating(date: string, value: number | null): Promise<void> {
    return this.setting("dayMarks", normalizeDayMarks, (cur) => ({ ...cur, [date]: value ?? 0 }));
  }
  /** 日ごとのスイッチ（名前・枠と、付けた日） */
  changeSwitches(fn: (s: DaySwitches) => DaySwitches): Promise<void> {
    return this.setting<unknown>("daySwitches", (raw) => raw, (raw) => packSwitches(fn(normalizeSwitches(raw))));
  }
  /** アプリの分け方（むだ・数えない） */
  setAppKind(app: string, kind: AppKind): Promise<void> {
    return this.setting("phoneSkip", normalizePhoneSkip, (cur) => setKind(cur, app, kind));
  }
  async addBucketItem(input: BucketItemInput): Promise<BucketItem> {
    const item: BucketItem = { ...input, id: newId(), userId: this.uid, createdAt: Date.now() };
    await this.put("bucketList", item.id, item);
    return item;
  }
  updateBucketItem(id: string, input: BucketItemInput): Promise<BucketItem> {
    return this.edit("bucketList", id, normalizeBucketItem, input);
  }
  deleteBucketItem(id: string): Promise<void> {
    return this.remove("bucketList", id);
  }
  async addLegacyItem(input: LegacyItemInput): Promise<LegacyItem> {
    const item: LegacyItem = { ...input, id: newId(), userId: this.uid, createdAt: Date.now() };
    await this.put("legacies", item.id, item);
    return item;
  }
  updateLegacyItem(id: string, input: LegacyItemInput): Promise<LegacyItem> {
    return this.edit("legacies", id, normalizeLegacyItem, input);
  }
  deleteLegacyItem(id: string): Promise<void> {
    return this.remove("legacies", id);
  }
  saveMonthPlan(plan: MonthPlan): Promise<void> {
    return this.put("settings", "monthPlan", { value: plan });
  }

  /* ------------------------------------------------------------ CORE */

  async saveUserProfile(input: UserProfileInput): Promise<UserProfile> {
    let out: UserProfile | undefined;
    const now = new Date().toISOString();
    await this.setting("profile", (v) => v, (v) => {
      out = { ...input, id: this.uid, createdAt: v ? normalizeUserProfile(v, this.uid).createdAt : now, updatedAt: now };
      return out;
    });
    return out as UserProfile;
  }
  changeSelfQA(fn: (qa: SelfQA) => SelfQA): Promise<void> {
    return this.setting("selfQA", normalizeSelfQA, fn);
  }
  /** 好きの種類・時期・いちばん（名前そのものは selfQA の collection） */
  changeLikes(fn: (book: LikesBook) => LikesBook): Promise<void> {
    return this.setting("likes", normalizeLikes, fn);
  }
  async saveSelfAskRecord(r: SelfAskRecord): Promise<void> {
    await this.put("selfAsk", r.id, r);
  }
  deleteSelfAskRecord(id: string): Promise<void> {
    return this.remove("selfAsk", id);
  }
  async addStrategyItem(input: StrategyItemInput): Promise<StrategyItem> {
    const item: StrategyItem = { ...input, id: newId(), userId: this.uid, createdAt: new Date().toISOString() };
    await this.put("strategies", item.id, item);
    return item;
  }
  updateStrategyItem(id: string, input: StrategyItemInput): Promise<StrategyItem> {
    return this.edit("strategies", id, normalizeStrategyItem, input);
  }
  deleteStrategyItem(id: string): Promise<void> {
    return this.remove("strategies", id);
  }
  changeTruthFields(fn: (list: TruthField[]) => TruthField[]): Promise<void> {
    return this.setting("truthFields", normalizeTruthFields, fn);
  }
  async addFavorite(input: FavoriteItemInput): Promise<FavoriteItem> {
    const now = Date.now();
    const item: FavoriteItem = { ...input, id: newId(), userId: this.uid, createdAt: now, updatedAt: now };
    await this.put("favorites", item.id, item);
    return item;
  }
  updateFavorite(id: string, input: FavoriteItemInput): Promise<FavoriteItem> {
    return this.edit("favorites", id, normalizeFavoriteItem, { ...input, updatedAt: Date.now() });
  }
  deleteFavorite(id: string): Promise<void> {
    return this.remove("favorites", id);
  }
  changeFavoriteGenres(fn: (list: FavoriteGenre[]) => FavoriteGenre[]): Promise<void> {
    return this.setting("favoriteGenres", normalizeFavoriteGenres, fn);
  }
  changeFavoriteInsights(fn: (list: FavoriteInsight[]) => FavoriteInsight[]): Promise<void> {
    return this.setting("favoriteInsights", normalizeFavoriteInsights, fn);
  }

  /* ------------------------------------------------------------ 日記（月ごとに1文書） */

  private changeMonth(month: string, fn: (list: DiaryEntry[]) => DiaryEntry[]): Promise<void> {
    return this.backend.change("diaryMonths", month, (d) => {
      const now = entriesOf(d);
      const next = fn(now);
      if (next === now) return d;
      return next.length > 0 ? { entries: next } : null;
    });
  }

  /** previousDate：日付を変えたときの前の日付 */
  async saveDiaryEntry(entry: DiaryEntry, previousDate?: string): Promise<void> {
    await this.changeMonth(monthOf(entry.date), (list) => [...list.filter((e) => e.id !== entry.id), entry]);
    // 別の月へ動かしたときは、新しい月に入れてから前の月を消す（逆だと途中で止まったときに消える）
    if (previousDate && monthOf(previousDate) !== monthOf(entry.date)) {
      await this.changeMonth(monthOf(previousDate), (list) => list.filter((e) => e.id !== entry.id));
    }
  }

  /** 今の中身に対して一部だけ直す（裏で写真を上げ終えたときなど）。もう無ければ何もしない */
  async editDiaryEntry(id: string, fn: (e: DiaryEntry) => DiaryEntry): Promise<void> {
    const found = (await this.get(diaryQ)).find((e) => e.id === id);
    if (!found) return;
    await this.changeMonth(monthOf(found.date), (list) => {
      const now = list.find((e) => e.id === id);
      if (!now) return list;
      const next = fn(now);
      return next === now ? list : list.map((e) => (e.id === id ? next : e));
    });
  }

  deleteDiaryEntry(entry: DiaryEntry): Promise<void> {
    return this.changeMonth(monthOf(entry.date), (list) => list.filter((e) => e.id !== entry.id));
  }

  /** 10年日記の取り込み（同じ id はMYMEで直したもの以外を書きかえる） */
  async importDiary(entries: DiaryEntry[]): Promise<{ added: number; updated: number; kept: number }> {
    const current = [...(await this.backend.fetchAll("diaryMonths")).values()].flatMap(entriesOf);
    const { next, ...result } = mergeImport(current, entries);
    const touched = new Set(entries.map((e) => monthOf(e.date)));
    await this.backend.writeAll([...byMonth(next)].filter(([m]) => touched.has(m)).map(([id, es]) => ({ table: "diaryMonths", id, value: { entries: es } })));
    return result;
  }

  /** 過去写真をまとめて日記につける（日付→写真の一覧）。つけた日数を返す */
  async attachDiaryPhotos(byDate: Map<string, string[]>): Promise<number> {
    const now = Date.now();
    const months = new Map<string, string[]>();
    for (const date of byDate.keys()) months.set(monthOf(date), [...(months.get(monthOf(date)) ?? []), date]);
    let changed = 0;
    for (const [month, dates] of months) {
      const count = { n: 0 };
      await this.changeMonth(month, (list) => {
        let next = list;
        count.n = 0;
        for (const date of dates) {
          const e = attachPhotos(next, date, byDate.get(date) ?? [], now);
          if (!e) continue;
          next = [...next.filter((x) => x.id !== e.id), e];
          count.n += 1;
        }
        return next;
      });
      changed += count.n;
    }
    return changed;
  }

  saveDailyInput(date: string, text: string | null): Promise<void> {
    return this.setting("dailyInputs", normalizeInputs, (cur) => {
      const next = { ...cur };
      if (text?.trim()) next[date] = text.trim();
      else delete next[date];
      return next;
    });
  }

  async saveDiaryIndex(items: DiaryIndex): Promise<void> {
    const months = new Map<string, DiaryIndex>();
    for (const [id, it] of Object.entries(items)) months.set(monthOf(it.d), { ...(months.get(monthOf(it.d)) ?? {}), [id]: it });
    await Promise.all(
      [...months].map(([m, part]) => this.backend.change("diaryIndex", m, (d) => ({ items: { ...((d?.items ?? {}) as Doc), ...part } }))),
    );
  }

  /** 日記を消した・別の月に動かしたとき、前の月の要約を消す */
  removeDiaryIndex(id: string, date: string): Promise<void> {
    return this.backend.change("diaryIndex", monthOf(date), (d) => {
      const items = { ...((d?.items ?? {}) as Doc) };
      if (!d || !(id in items)) return d;
      delete items[id];
      return { items };
    });
  }

  /** 日記の写真の小さい版（data: URL）。ドライブの連携が切れていても一覧に出せるように置いておく */
  getPhotoThumb(id: string): Promise<string | null> {
    return this.backend.getThumb(id);
  }
  savePhotoThumb(id: string, dataUrl: string): Promise<void> {
    return this.backend.saveThumb(id, dataUrl);
  }

  /* ------------------------------------------------------------ 家計（月ごとに1文書） */

  /** マネフォの CSV を取り込む（出し直した年は入れかえ）。保存先の今の中身を読み直してから、変わる月だけまとめて書く */
  async importMoney(files: MoneyFile[]): Promise<MoneyPlan> {
    const old = await this.backend.fetchAll("moneyMonths");
    const plan = planImport([...old.values()].flatMap(moneyRowsOf), files);
    const next = moneyByMonth(plan.rows);
    const ops: BatchOp[] = [];
    for (const [id, rows] of next) if (!same(old.get(id), { rows })) ops.push({ table: "moneyMonths", id, value: { rows } });
    // 読めない明細だけの月は、中身が分からないまま消さない
    for (const [id, d] of old) if (!next.has(id) && moneyRowsOf(d).length > 0) ops.push({ table: "moneyMonths", id, value: null });
    if (ops.length > 0) await this.backend.writeAll(ops);
    return plan;
  }
  saveMoneyStartYear(year: number): Promise<void> {
    return this.put("settings", "moneyStartYear", { value: year });
  }
  /** 残高の推移を足す（同じ日は新しいほうで上書き、ほかの日は残す） */
  importBalance(next: Balance): Promise<void> {
    return this.setting("moneyBalance", normalizeBalance, (now) => packBalance(mergeBalance(unpackBalance(now), next)));
  }
  /** 銀行口座ごとに本人が入れた残高 */
  changeMoneyBanks(fn: (all: Anchors) => Anchors): Promise<void> {
    return this.setting("moneyBanks", normalizeAnchors, fn);
  }
  /** 明細の分け方（毎月決まって出る・ふだん・特別）を本人が直したもの */
  changeMoneyMarks(fn: (marks: MoneyMarks) => MoneyMarks): Promise<void> {
    return this.setting("moneyMarks", normalizeMarks, fn);
  }
  /** できごとの合計 */
  changeMoneyEvents(fn: (events: MoneyEvent[]) => MoneyEvent[]): Promise<void> {
    return this.setting("moneyEvents", normalizeEvents, fn);
  }
  /** 1年のまとめを年表に出す年 */
  changeMoneyYears(fn: (years: number[]) => number[]): Promise<void> {
    return this.setting("moneyOnTimeline", normalizeYears, fn);
  }

  /* ------------------------------------------------------------ ほかのアプリから */

  /** 読書記録の取り込み直し（前の分と入れかわる） */
  async saveReadingLog(books: ReadBook[], importedAt: string): Promise<void> {
    const old = await this.backend.fetchAll("readingLog");
    const keep = new Set(books.map((b) => b.id));
    await this.backend.writeAll([
      ...books.map((b): BatchOp => ({ table: "readingLog", id: b.id, value: doc(b) })),
      ...[...old.keys()].filter((id) => !keep.has(id)).map((id): BatchOp => ({ table: "readingLog", id, value: null })),
      { table: "settings", id: "readingLogMeta", value: { value: { importedAt, count: books.length } } },
    ]);
  }
  changePeople(fn: (book: PeopleBook) => PeopleBook): Promise<void> {
    return this.setting("people", normalizePeopleBook, fn);
  }
  saveDriveLink(kind: "reading" | "zukan", link: DriveLink | null): Promise<void> {
    return this.put("settings", `driveLink_${kind}`, { value: link });
  }

  /* ------------------------------------------------------------ AI */

  saveGeminiKey(key: string): Promise<void> {
    return this.put("settings", "geminiKey", { value: key });
  }
  changeGeminiWords(fn: (words: string[]) => string[]): Promise<void> {
    return this.setting("geminiWords", (v) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []), fn);
  }
  saveGeminiStyle(style: DiaryStyle | null): Promise<void> {
    return this.put("settings", "geminiStyle", { value: style });
  }

  /* ------------------------------------------------------------ 毎朝4時のサーバーのバックアップ */

  /** 設定と前回の結果（クラウドのときだけ。この端末だけのときは null）。結果はサーバーが書くので、毎回読み直す */
  async getServerBackup(): Promise<{ config: ServerBackupConfig | null; last: ServerBackupLast | null }> {
    if (this.backend.kind === "local") return { config: null, last: null };
    return this.get(serverBackupQ);
  }
  async saveServerBackup(config: ServerBackupConfig | null): Promise<void> {
    if (this.backend.kind === "local") throw new Error("毎朝のバックアップはクラウドに保存しているときだけ使える");
    await this.put("settings", "serverBackup", { value: config });
  }

  /* ------------------------------------------------------------ バックアップ */

  private async fetchTables(): Promise<Map<Table, Rows>> {
    return new Map(await Promise.all(TABLES.map(async (t) => [t, await this.backend.fetchAll(t)] as const)));
  }

  /** 全部を書き出す（保存先から読み直す）。rescue：電波が無いときは手元の控えで書き出す（画面が落ちたとき用） */
  async exportAllData(rescue = false): Promise<ExportedData> {
    try {
      return exportFrom(await this.fetchTables());
    } catch (e) {
      if (!rescue) throw e;
      await Promise.allSettled(TABLES.map((t) => this.backend.ready(t)));
      return exportFrom(new Map(TABLES.map((t) => [t, this.backend.rows(t) ?? new Map<string, Doc>()])));
    }
  }

  /** バックアップの中身で今の記録を置き換える（電波が要る） */
  async importData(data: unknown, onProgress?: (done: number, total: number) => void): Promise<void> {
    await this.replaceAll(parseBackup(this.uid, data), onProgress);
  }

  /** 先に全部書いてから、バックアップに無いものを消す（途中で切れても記録が欠けない） */
  async replaceAll(parsed: ParsedBackup, onProgress?: (done: number, total: number) => void): Promise<void> {
    const existing = new Map<Table, Rows>();
    await Promise.all([...parsed.tables.keys()].map(async (t) => existing.set(t, await this.backend.fetchAll(t))));
    await this.backend.writeAll(backupOps(parsed, existing), onProgress);
  }

  /** 保存先にある件数（移しかえの確認用） */
  async countAll(): Promise<Map<Table, Set<string>>> {
    return new Map([...(await this.fetchTables())].map(([t, rows]) => [t, new Set(rows.keys())]));
  }
}
