// src/components/AutoBackupManager.tsx — 裏で定期的に Google ドライブへバックアップする
//
// 前にうまくいった時刻（端末に控えてある）から決まった時間がたっていたら取る。前と同じ中身なら送らない。
// クラウドに保存しているときは、記録そのものが自動で守られているので間隔を空ける（書き出しのたびに全部読むので、読み取りの回数を抑える）。
import { useEffect, useRef } from "react";
import { useDriveSync } from "../hooks/useDriveSync";
import { getStorageMode } from "../infrastructure/storageMode";

const GAP_MS = getStorageMode() === "cloud" ? 6 * 60 * 60_000 : 15 * 60_000;
/** 開いた直後は画面の読み込みを先にして、少し待ってから */
const START_MS = 20_000;
const CHECK_MS = 5 * 60_000;
/** うまくいかなかったときに、次に試すまで */
const RETRY_MS = 30 * 60_000;

export const AutoBackupManager = (): null => {
  const { signedIn, backupNow, lastBackupAt } = useDriveSync();
  const last = useRef(lastBackupAt);
  last.current = lastBackupAt;

  useEffect(() => {
    if (!signedIn) return;
    let running = false;
    let triedAt = 0;
    const check = (): void => {
      if (running || Date.now() - (last.current ?? 0) < GAP_MS || Date.now() - triedAt < RETRY_MS) return;
      running = true;
      triedAt = Date.now();
      void backupNow({ label: "Auto", silent: true, skipIfUnchanged: true }).finally(() => {
        running = false;
      });
    };
    const start = setTimeout(check, START_MS);
    const every = setInterval(check, CHECK_MS);
    const onHide = (): void => {
      if (document.visibilityState === "hidden") check();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearTimeout(start);
      clearInterval(every);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [signedIn, backupNow]);

  return null;
};
