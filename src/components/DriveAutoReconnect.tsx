// src/components/DriveAutoReconnect.tsx — ドライブに自動でつなぎ直して、アップ待ちの写真を上げる（2026-12-20、本人「自動でつなぎ直して」）
//
// ブラウザのアプリでは Google の許可（トークン）が1時間ほどで切れる。取り直すと Google の白い画面が一瞬開いて閉じる。
// 使っている最中に出るとびっくりするので（2026-12-22 本人）、取り直すのはアプリを開いた・前に戻した直後だけにした。
//   1. 開いた・戻ったとき、つないだことがあって、切れている／30分以内に切れるなら、画面を出さずに取り直す（その後アップ待ちを上げる）
//   2. 使っている最中（切れる5分前の取り直し・触ったときの取り直し）はもうしない。切れていたらアップ待ちは次に開いたときに上がる
//   前の動き（5分前・触ったとき）に戻すときは REFRESH_WHILE_USING を true に
// 一度もつないだことがない人には何もしない（日々の「今すぐ上げる」からつなぐ）。
import { useEffect } from "react";
import { useLifeStore } from "../domain/LifeStoreContext";
import { driveService } from "../infrastructure/GoogleDriveService";
import { processQueue, queueCounts, subscribeQueue } from "./hibi/uploadQueue";

const REFRESH_BEFORE_MS = 5 * 60_000;
const REFRESH_ON_OPEN_MS = 30 * 60_000;
const REFRESH_WHILE_USING = false;

export const DriveAutoReconnect: React.FC = () => {
  const store = useLifeStore();

  useEffect(() => {
    if (!driveService.isConfigured) return;
    let alive = true;
    let busy = false;
    let tapArmed = false;
    let tapTried = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const waiting = async (): Promise<number> => {
      const c = await queueCounts();
      return c.photos + c.videos;
    };

    const onTap = (): void => {
      tapArmed = false;
      tapTried = true;
      document.removeEventListener("pointerup", onTap, true);
      if (driveService.isSignedIn) return;
      driveService
        .signIn()
        .then(() => processQueue(store))
        .catch((e: unknown) => console.warn("ドライブにつなぎ直せなかった", e));
    };
    const armTap = (): void => {
      if (!REFRESH_WHILE_USING || tapArmed || tapTried) return;
      tapArmed = true;
      document.addEventListener("pointerup", onTap, true);
    };

    const schedule = (): void => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (!REFRESH_WHILE_USING || !driveService.isSignedIn) return;
      timer = setTimeout(() => void refreshSoon(), Math.max(10_000, driveService.expiresInMs - REFRESH_BEFORE_MS));
    };

    const refreshSoon = async (): Promise<void> => {
      if (!alive || document.visibilityState !== "visible" || busy) return;
      if (driveService.isSignedIn && driveService.expiresInMs > REFRESH_BEFORE_MS) return schedule();
      busy = true;
      try {
        await driveService.trySilent();
      } finally {
        busy = false;
      }
    };

    const check = async (): Promise<void> => {
      if (!alive || busy || document.visibilityState !== "visible" || !driveService.wasLinked) return;
      if (driveService.isSignedIn && (driveService.expiresInMs > REFRESH_ON_OPEN_MS || !driveService.canRefreshNow)) {
        if ((await waiting()) > 0) void processQueue(store);
        return;
      }
      // 切れている／もうすぐ切れる：開いた直後だけ取り直す（使っている最中はしない）
      if (!driveService.canRefreshNow) return;
      busy = true;
      let ok = false;
      try {
        ok = await driveService.trySilent();
      } finally {
        busy = false;
      }
      if (ok) void processQueue(store);
      else armTap();
    };

    const onVisible = (): void => {
      if (document.visibilityState !== "visible") return;
      driveService.markOpened();
      tapTried = false;
      void check();
    };

    void check();
    schedule();
    const offQ = subscribeQueue(() => void check());
    const offD = driveService.subscribe(schedule);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      alive = false;
      offQ();
      offD();
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      document.removeEventListener("pointerup", onTap, true);
    };
  }, [store]);

  return null;
};
