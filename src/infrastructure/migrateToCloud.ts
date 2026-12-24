// src/infrastructure/migrateToCloud.ts — 端末内の記録をクラウド（Firestore）に写して、件数をくらべる
//
// 端末内の記録は消さない（読むだけ）。写したあとサーバーに件数を聞いて、全部そろっていたら切り替えてよい。
import { parseBackup, TABLE_SECTIONS } from "../domain/backup";
import type { ExportedData } from "../domain/models";
import { cloudStore, localStore } from "./storageMode";

export interface CountRow {
  label: string;
  local: number;
  cloud: number;
}

/** 端末内の記録を全部読む（書き出しファイルにもこれを使う） */
export const readLocalData = async (uid: string): Promise<ExportedData> => {
  localStore.start(uid);
  return localStore.exportAllData();
};

/** クラウドにもう記録があるか（2回目の移しかえで上書きしないための確認） */
export const cloudHasData = async (uid: string): Promise<boolean> => {
  cloudStore.start(uid);
  const counts = await cloudStore.countAll();
  return TABLE_SECTIONS.some((s) => (counts.get(s.table)?.size ?? 0) > 0) || counts.get("settings")?.has("profile") === true;
};

/** 写して、くらべる。戻り値の ok が true なら全部そろっている */
export const copyToCloud = async (uid: string, data: ExportedData): Promise<{ rows: CountRow[]; ok: boolean }> => {
  cloudStore.start(uid);
  const parsed = parseBackup(uid, data);
  await cloudStore.replaceAll(parsed);
  const counts = await cloudStore.countAll();

  // 端末にもともとある数（読み取りで落ちた行がないかも、ここで分かる）
  const raw = (key: string): number | null => (Array.isArray(data[key]) && key !== "diary" ? (data[key] as unknown[]).length : null);
  const rows: CountRow[] = TABLE_SECTIONS.filter((s) => s.table !== "bodyRatings").map((s) => ({
    label: s.label,
    local: raw(s.key) ?? parsed.tables.get(s.table)?.size ?? 0,
    cloud: counts.get(s.table)?.size ?? 0,
  }));
  const settings = [...parsed.settings.keys()];
  rows.push({ label: "プロフィール・設定", local: settings.length, cloud: settings.filter((k) => counts.get("settings")?.has(k)).length });
  return { rows, ok: rows.every((r) => r.local === r.cloud) };
};
