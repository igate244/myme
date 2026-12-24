// src/infrastructure/restore.ts — バックアップから戻す（置き換える前に、今の記録をファイルに残す）
import type { LifeStore } from "../domain/LifeStore";
import { toFileTimestamp } from "../utils/dateUtils";
import { downloadJson } from "../utils/download";

export const restoreInto = async (store: LifeStore, data: unknown, onProgress?: (done: number, total: number) => void): Promise<void> => {
  try {
    downloadJson(`MYME_BeforeRestore_${toFileTimestamp()}.json`, await store.exportAllData());
  } catch (e) {
    console.error(e);
    if (!window.confirm("今の記録の控えをファイルに残せなかった。それでも戻す？")) throw new Error("戻すのをやめた");
  }
  await store.importData(data, onProgress);
};
