// src/components/DriveAutoReconnect.tsx — ドライブに自動でつなぎ直して、アップ待ちの写真を上げる（2026-12-20、本人「自動でつなぎ直して」）
//
// ブラウザのアプリでは Google の許可（トークン）が1時間ほどで切れる。
//   1. アプリを開いた・前に戻した・アップ待ちが増えたとき、待ちがあってつながっていなければ、画面を出さずに取り直す
//   2. 切れる5分前にも、画面を出さずに取り直しておく
//   3. 画面なしで取れなかったら、次に画面のどこかを触ったときに取り直す（ブラウザは触った流れでないと Google の画面を出させてくれない。
//      一度許可していれば、一瞬開いてすぐ閉じる）。触ったときの取り直しは前に戻るごとに1回だけ（キャンセルされたらしつこくしない）
// 一度もつないだことがない人には何もしない（日々の「今すぐ上げる」からつなぐ）。
import { useEffect } from "react";
import { useLifeStore } from "../domain/LifeStoreContext";
import { driveService } from "../infrastructure/GoogleDriveService";
import { processQueue, queueCounts, subscribeQueue } from "./hibi/uploadQueue";

const REFRESH_BEFORE_MS = 5 * 60_000;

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
      if (tapArmed || tapTried) return;
      tapArmed = true;
      document.addEventListener("pointerup", onTap, true);
    };

    const schedule = (): void => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (!driveService.isSignedIn) return;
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
      if (driveService.isSignedIn) {
        if (driveService.expiresInMs <= REFRESH_BEFORE_MS) await refreshSoon();
        if ((await waiting()) > 0) void processQueue(store);
        return;
      }
      if ((await waiting()) === 0) return;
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
