// src/components/linked/LinkedAutoImport.tsx — アプリを開いたとき（と戻ってきたとき、30分おきまで）、つないだファイルが更新されていれば取り込む（2026-12-21）
// 画面には何も出さない。ドライブにつながっていない・失敗したときは何もしない（設定の「最新を取り込む」で手でできる）。
import { useEffect } from "react";
import { useAuth } from "../../auth/AuthContext";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { driveLinkQ } from "../../store/queries";
import { importLinked, type LinkKind } from "./linkedImport";

const GAP_MS = 30 * 60_000;
let lastRun = 0;

export const LinkedAutoImport = (): null => {
  const { user } = useAuth();
  const store = useLifeStore();
  useEffect(() => {
    if (!user) return;
    let busy = false;
    const check = async (): Promise<void> => {
      if (busy || Date.now() - lastRun < GAP_MS || document.visibilityState !== "visible" || !driveService.wasLinked) return;
      busy = true;
      lastRun = Date.now();
      try {
        for (const kind of ["reading", "zukan"] as LinkKind[]) {
          const link = await store.get(driveLinkQ[kind]).catch(() => null);
          if (!link) continue;
          await driveService.accessToken(false); // 画面は出さない
          await importLinked(store, kind, link, false).catch((e: unknown) => console.warn("自動取り込みできなかった", kind, e));
        }
      } catch {
        /* つながっていなければ何もしない */
      } finally {
        busy = false;
      }
    };
    const t = setTimeout(() => void check(), 5000);
    const onVis = (): void => void check();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [user, store]);
  return null;
};
