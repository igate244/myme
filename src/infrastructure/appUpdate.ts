// src/infrastructure/appUpdate.ts — 新しい版への切り替え（2026-12-25）
//
// ホーム画面のアプリは閉じずに何日も裏に残るので、直した版がなかなか出てこなかった。
// 前に出てくるたびに新しい版を探し、しばらく裏に置いてから戻ったときに、書きかけが無ければ開き直す。
import { isUploading } from "../components/hibi/uploadQueue";
import { FRESH_MS, startOver } from "../startAt";
import { isSheetOpen } from "../hooks/useBackClose";

const AWAY_MS = 5 * 60_000;

/** 開き直しても、書きかけや作業の途中を消さないか。data-kept は、打った分をその場で控えている欄（ホームの買い物メモなど）。いつも出ている欄を数えると、いつまでも新しい版にならない */
const nothingInProgress = (): boolean => !isSheetOpen() && !isUploading() && !document.querySelector("textarea:not([data-kept]), input:not([type=checkbox]):not([type=file]):not([data-kept])");

export const watchAppUpdate = (): void => {
  const sw = navigator.serviceWorker;
  let ready = false;
  let hiddenAt = 0;
  // 最初に入ったときは切り替えではない
  const hadOne = sw.controller !== null;
  sw.addEventListener("controllerchange", () => {
    ready = hadOne || ready;
  });
  sw.register("/sw.js")
    .then((reg) => {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
          hiddenAt = Date.now();
          return;
        }
        if (ready && Date.now() - hiddenAt > AWAY_MS && nothingInProgress()) {
          // 長く離れていたら、新しい版もホームから
          if (Date.now() - hiddenAt >= FRESH_MS) startOver();
          window.location.reload();
          return;
        }
        reg?.update()?.catch(() => undefined);
      });
    })
    .catch(() => undefined);
};
