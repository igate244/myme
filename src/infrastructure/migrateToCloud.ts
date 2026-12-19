// src/infrastructure/migrateToCloud.ts — 端末内の記録をクラウド（Firestore）に写して、件数をくらべる
//
// 端末内の記録は消さない（読むだけ）。写したあとサーバーに件数を聞いて、全部そろっていたら切り替えてよい。
import { parseBackup } from "../domain/backup";
import type { ExportedData } from "../domain/models";
import { CLOUD_COLLECTIONS, type CloudCollection } from "./FirestoreLifeStore";
import { cloudStore, localStore } from "./storageMode";

export interface CountRow {
  label: string;
  local: number;
  cloud: number;
}

const LABELS: Record<CloudCollection, string> = {
  lifeLogs: "ライフログ",
  bucketList: "やりたいこと",
  strategies: "真理図鑑・名言",
  companions: "人物名鑑（今は画面なし）",
  experiments: "実験（今は画面なし）",
  legacies: "遺すもの",
  counterItems: "カウンター（今は画面なし）",
  counterLogs: "カウンターの記録",
  growthLogs: "子どもの記録",
  familyMembers: "子ども（家族）",
  moodLogs: "気持ちの記録",
  favorites: "好きなもの",
  diaryMonths: "日記（月ごと）",
};

/** 端末内の記録を全部読む（書き出しファイルにもこれを使う） */
export const readLocalData = (uid: string): Promise<ExportedData> => localStore.exportAllData(uid);

/** クラウドにもう記録があるか（2回目の移しかえで上書きしないための確認） */
export const cloudHasData = async (): Promise<boolean> => {
  const counts = await cloudStore.countOnServer();
  return CLOUD_COLLECTIONS.some(([name]) => counts[name] > 0) || counts.settings.includes("profile");
};

/** 写して、くらべる。戻り値の ok が true なら全部そろっている */
export const copyToCloud = async (uid: string, data: ExportedData): Promise<{ rows: CountRow[]; ok: boolean }> => {
  const parsed = parseBackup(uid, data);
  await cloudStore.replaceAll(parsed);
  const counts = await cloudStore.countOnServer();

  const expected: Record<CloudCollection, number> = {
    lifeLogs: parsed.lifeLog.length,
    bucketList: parsed.bucketList.length,
    strategies: parsed.strategies.length,
    companions: parsed.companions.length,
    experiments: parsed.experiments.length,
    legacies: parsed.legacies.length,
    counterItems: parsed.counterItems.length,
    counterLogs: parsed.counterLogs.length,
    growthLogs: parsed.growthLogs.length,
    familyMembers: parsed.familyMembers.length,
    moodLogs: parsed.moodLogs.length,
    favorites: parsed.favorites?.length ?? 0,
    diaryMonths: parsed.diary ? new Set(parsed.diary.map((e) => e.date.slice(0, 7))).size : 0,
  };
  const rows: CountRow[] = CLOUD_COLLECTIONS.map(([name]) => ({ label: LABELS[name], local: expected[name], cloud: counts[name] }));

  const settingKeys = [
    parsed.profile ? "profile" : null,
    parsed.customEmotions ? "customEmotions" : null,
    parsed.truthFields ? "truthFields" : null,
    parsed.favoriteGenres ? "favoriteGenres" : null,
    parsed.favoriteInsights ? "favoriteInsights" : null,
    parsed.annualEvents ? "annualEvents" : null,
    parsed.todos ? "todos" : null,
  ].filter((k): k is string => k !== null);
  const settingsFound = settingKeys.filter((k) => counts.settings.includes(k)).length;
  rows.push({ label: "プロフィール・設定", local: settingKeys.length, cloud: settingsFound });

  // 端末内 DB の書き出しと、読み取った数がずれていないか（読み取りで落ちた行がないか）も見る
  const rawLengths: Partial<Record<CloudCollection, number>> = {
    lifeLogs: data.lifeLog.length,
    bucketList: data.bucketList.length,
    strategies: data.strategies.length,
    legacies: data.legacies.length,
    growthLogs: data.growthLogs.length,
    favorites: data.favorites?.length ?? 0,
  };
  const parsedMatchesRaw = (Object.keys(rawLengths) as CloudCollection[]).every((k) => rawLengths[k] === expected[k]);

  const ok = parsedMatchesRaw && rows.every((r) => r.local === r.cloud);
  return { rows, ok };
};
