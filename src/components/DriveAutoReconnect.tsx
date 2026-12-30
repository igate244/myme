// src/components/DriveAutoReconnect.tsx — ドライブに自動でつなぎ直して、アップ待ちの写真を上げる（2026-12-20、本人「自動でつなぎ直して」）
//
// ブラウザのアプリでは Google の許可（トークン）が1時間ほどで切れる。取り直すと Google の白い画面が一瞬開いて閉じる。
// 使っている最中に出るとびっくりするので（2026-12-22 本人）、取り直すのはアプリを開いた・前に戻した直後だけ。
// 切れている／30分以内に切れるなら、画面を出さずに取り直して、アップ待ちを上げる。
// 一度もつないだことがない人には何もしない（日記の「今すぐ上げる」からつなぐ）。
import { useEffect } from "react";
import { useLifeStore } from "../domain/LifeStoreContext";
import { SERVER_BACKUP_ACCOUNT } from "../config";
import { driveService } from "../infrastructure/GoogleDriveService";
import { processQueue, subscribeQueue } from "./hibi/uploadQueue";
import { syncLooksLater } from "./kiroku/driveLooks";
import { refillSlots } from "./kiroku/familySlots";

const REFRESH_ON_OPEN_MS = 30 * 60_000;

export const DriveAutoReconnect = (): null => {
  const store = useLifeStore();
  useEffect(() => {
    if (!driveService.isConfigured) return;
    let alive = true;
    let busy = false;
    // 一番上に並んでいたフォルダを「MYME」の中へ（済んでいれば何もしない。失敗したら、次につながった時に続きから）
    const tidy = async (): Promise<void> => {
      if (!driveService.isSignedIn) return;
      try {
        const { config } = await store.getServerBackup();
        await driveService.tidyFolders(config ? { ids: [config.backupFileId, config.todoFileId], account: SERVER_BACKUP_ACCOUNT } : null);
      } catch (e) {
        console.error(e);
      }
    };
    const push = (): void => {
      void processQueue(store).catch((e: unknown) => console.error(e));
      void tidy();
      void refillSlots(store).catch((e: unknown) => console.error(e));
      syncLooksLater(store);
    };

    const check = async (): Promise<void> => {
      if (!alive || busy || document.visibilityState !== "visible" || !driveService.wasLinked) return;
      const enough = driveService.isSignedIn && driveService.expiresInMs > REFRESH_ON_OPEN_MS;
      if (enough || !driveService.canRefreshNow) {
        if (driveService.isSignedIn) push();
        return;
      }
      busy = true;
      try {
        if (await driveService.trySilent()) push();
      } finally {
        busy = false;
      }
    };
    const onVisible = (): void => {
      if (document.visibilityState !== "visible") return;
      driveService.markOpened();
      void check();
    };

    void check();
    const offD = driveService.subscribe(() => void tidy());
    const offQ = subscribeQueue(() => void check());
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      alive = false;
      offQ();
      offD();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [store]);
  return null;
};
