// src/infrastructure/db.ts
//
// IndexedDB（Dexie）のスキーマ定義。
//
// 過去のバージョン定義は消さずに残すこと。Dexie は宣言されたバージョンを順に適用して
// 既存のデータベースを移行するため、古い定義を消すと既存データの移行経路が失われる。

import Dexie from "dexie";
import type { Table } from "dexie";
import type {
  UserProfile, LifeLog, BucketItem, StrategyItem, Companion,
  Experiment, LegacyItem, CounterItem, CounterLog, GrowthLog, FamilyMember, MoodLog, FavoriteItem, DiaryEntry,
} from "../domain/models";
import type { Work } from "../domain/growth";
import type { WorkWord } from "../domain/growthShare";

export type MymeDatabase = Dexie & {
  userProfile: Table<UserProfile, string>;
  lifeLogs: Table<LifeLog, string>;
  bucketList: Table<BucketItem, string>;
  strategies: Table<StrategyItem, string>;
  companions: Table<Companion, string>;
  experiments: Table<Experiment, string>;
  legacies: Table<LegacyItem, string>;
  counterItems: Table<CounterItem, string>;
  counterLogs: Table<CounterLog, number>;
  growthLogs: Table<GrowthLog, string>;
  familyMembers: Table<FamilyMember, string>;
  moodLogs: Table<MoodLog, string>;
  appSettings: Table<{ id: string; value: unknown }, string>;
  favorites: Table<FavoriteItem, string>;
  diary: Table<DiaryEntry, string>;
  works: Table<Work, string>;
  workWords: Table<WorkWord, string>;
  workSlots: Table<{ id: string }, string>;
  videoLooks: Table<{ id: string }, string>;
};

export const db = new Dexie("MymeDatabase") as MymeDatabase;

// --- v2: これまで使われていたスキーマ（既存データの移行元として残す） ---
db.version(2).stores({
  lifeLogs: "id, date, tags, userId",
  bucketList: "id, status, userId",
  strategies: "id, type, userId",
  companions: "id, category, userId",
  experiments: "id, status, userId",
  userProfile: "id",
  legacies: "id, userId",
  counterItems: "id, userId",
  counterLogs: "++id, itemId, date",
  growthLogs: "id, childId, date, tags",
  familyMembers: "id, order",
});

// --- v3 の変更点 ---
//  * strategies の "type" は実在しない項目を指していた索引なので category に修正
//  * lifeLogs / growthLogs の "tags" は配列をそのまま索引化していて検索に使えなかったため除去
//  * counterLogs に [itemId+date] の複合索引を追加（特定日の記録の取得・置き換えが速くなる）
//  * counterItems に order 索引を追加（並び替えの保存に対応）
db.version(3).stores({
  lifeLogs: "id, userId, date",
  bucketList: "id, userId, status",
  strategies: "id, userId, category",
  companions: "id, userId, category",
  experiments: "id, userId, status",
  userProfile: "id",
  legacies: "id, userId, forWho",
  counterItems: "id, userId, order",
  counterLogs: "++id, itemId, date, [itemId+date]",
  growthLogs: "id, childId, date",
  familyMembers: "id, order",
});

// --- v4 の変更点（2026年10月：指針の作り直し） ---
//  * moodLogs：気持ちを選んで読んだあとの一言（「何があった？」）
//  * appSettings：自分で足した気持ちなどの設定（id と value だけの入れ物）
db.version(4).stores({
  lifeLogs: "id, userId, date",
  bucketList: "id, userId, status",
  strategies: "id, userId, category",
  companions: "id, userId, category",
  experiments: "id, userId, status",
  userProfile: "id",
  legacies: "id, userId, forWho",
  counterItems: "id, userId, order",
  counterLogs: "++id, itemId, date, [itemId+date]",
  growthLogs: "id, childId, date",
  familyMembers: "id, order",
  moodLogs: "id, date",
  appSettings: "id",
});

// --- v5 の変更点（2026-12-19：好きなもの） ---
//  * favorites：好きなもの・嫌いなもの（ジャンルの一覧と気づきは appSettings に置く）
db.version(5).stores({
  lifeLogs: "id, userId, date",
  bucketList: "id, userId, status",
  strategies: "id, userId, category",
  companions: "id, userId, category",
  experiments: "id, userId, status",
  userProfile: "id",
  legacies: "id, userId, forWho",
  counterItems: "id, userId, order",
  counterLogs: "++id, itemId, date, [itemId+date]",
  growthLogs: "id, childId, date",
  familyMembers: "id, order",
  moodLogs: "id, date",
  appSettings: "id",
  favorites: "id, userId, genreId",
});

// --- v6 の変更点（2026-12-20：日記） ---
//  * diary：日記（10年日記から取り込んだものとMYMEで書いたもの）
db.version(6).stores({
  lifeLogs: "id, userId, date",
  bucketList: "id, userId, status",
  strategies: "id, userId, category",
  companions: "id, userId, category",
  experiments: "id, userId, status",
  userProfile: "id",
  legacies: "id, userId, forWho",
  counterItems: "id, userId, order",
  counterLogs: "++id, itemId, date, [itemId+date]",
  growthLogs: "id, childId, date",
  familyMembers: "id, order",
  moodLogs: "id, date",
  appSettings: "id",
  favorites: "id, userId, genreId",
  diary: "id, date",
});

// --- v7 の変更点（2026-12-29：子どもの作品） ---
//  * works：絵・工作・作文（写真そのものはドライブ）
db.version(7).stores({
  lifeLogs: "id, userId, date",
  bucketList: "id, userId, status",
  strategies: "id, userId, category",
  companions: "id, userId, category",
  experiments: "id, userId, status",
  userProfile: "id",
  legacies: "id, userId, forWho",
  counterItems: "id, userId, order",
  counterLogs: "++id, itemId, date, [itemId+date]",
  growthLogs: "id, childId, date",
  familyMembers: "id, order",
  moodLogs: "id, date",
  appSettings: "id",
  favorites: "id, userId, genreId",
  diary: "id, date",
  works: "id, childId",
});

// --- v8 の変更点（2026-12-29：家族と共有） ---
//  * workWords：作品へのひとこと　* workSlots：家族の写真のための空のファイル
db.version(8).stores({
  lifeLogs: "id, userId, date",
  bucketList: "id, userId, status",
  strategies: "id, userId, category",
  companions: "id, userId, category",
  experiments: "id, userId, status",
  userProfile: "id",
  legacies: "id, userId, forWho",
  counterItems: "id, userId, order",
  counterLogs: "++id, itemId, date, [itemId+date]",
  growthLogs: "id, childId, date",
  familyMembers: "id, order",
  moodLogs: "id, date",
  appSettings: "id",
  favorites: "id, userId, genreId",
  diary: "id, date",
  works: "id, childId",
  workWords: "id, workId",
  workSlots: "id",
});

// --- v9 の変更点（2026-12-30：ドライブで開く動画） ---
//  * videoLooks：動画1本ごとの、家族に付けた「見る」許しの控え
db.version(9).stores({
  lifeLogs: "id, userId, date",
  bucketList: "id, userId, status",
  strategies: "id, userId, category",
  companions: "id, userId, category",
  experiments: "id, userId, status",
  userProfile: "id",
  legacies: "id, userId, forWho",
  counterItems: "id, userId, order",
  counterLogs: "++id, itemId, date, [itemId+date]",
  growthLogs: "id, childId, date",
  familyMembers: "id, order",
  moodLogs: "id, date",
  appSettings: "id",
  favorites: "id, userId, genreId",
  diary: "id, date",
  works: "id, childId",
  workWords: "id, workId",
  workSlots: "id",
  videoLooks: "id",
});
