// src/startAt.ts — 新しく開いた時は、必ずホームから始める（2026-12-30 本人「初めて開くときは必ずトップ画面にして」）
//
// ほかのアプリを見て戻っただけ（写真を選ぶ・ドライブで動画を見る）なら、見ていた画面のまま。
//   * アプリが裏で生きていた：30分より短ければそのまま、長ければ新しく開いたのと同じにホームへ（書きかけ・開いている画面があれば動かさない）
//   * 端末がその間にアプリを落とした・読み直した（新しい版・Google のログインから戻った）：離れてから30分以内なら、見ていた画面から
//   * 閉じて開き直した：sessionStorage が空なので、いつもホームから
// アイコンの長押しとウィジェットの入口（?new=…、navigation.ts）は、頼まれた画面を開く
import { isSheetOpen } from "./hooks/useBackClose";
import { peekNewIntent } from "./navigation";

export const FRESH_MS = 30 * 60_000;
const LEFT_AT = "myme.leftAt";

/** 前に見ていた画面から続けるか */
export const keepsPlace = (o: { asked: boolean; leftAt: number; now: number }): boolean => o.asked || (o.leftAt > 0 && o.now >= o.leftAt && o.now - o.leftAt < FRESH_MS);

const leftAt = (): number => {
  try {
    return Number(sessionStorage.getItem(LEFT_AT)) || 0;
  } catch {
    return 0;
  }
};
let forget = false;
const leave = (): void => {
  try {
    if (forget) sessionStorage.removeItem(LEFT_AT);
    else sessionStorage.setItem(LEFT_AT, String(Date.now()));
  } catch {
    /* 控えられなければ、次はホームから */
  }
};
/** このあと読み直しても、ホームから始める（長く離れていて、新しい版にする時） */
export const startOver = (): void => {
  forget = true;
};

/** 画面を出す前に1回だけ呼ぶ */
export const startAt = (): void => {
  if (window.location.hash && !keepsPlace({ asked: peekNewIntent() !== null, leftAt: leftAt(), now: Date.now() })) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && leave());
  window.addEventListener("pagehide", leave);
};

/** 開いている画面や、打ちかけの文字がある（控えのある欄 data-kept は数えない） */
const busy = (): boolean => isSheetOpen() || [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("textarea:not([data-kept]), input:not([type=checkbox]):not([type=file]):not([type=date]):not([data-kept])")].some((e) => e.value !== "");

/** 長く離れて戻ってきたら goHome を呼ぶ */
export const onLongAway = (goHome: () => void): (() => void) => {
  let hiddenAt = 0;
  const see = (): void => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      return;
    }
    const away = hiddenAt > 0 && Date.now() - hiddenAt >= FRESH_MS;
    hiddenAt = 0;
    if (away && !busy()) goHome();
  };
  document.addEventListener("visibilitychange", see);
  return () => document.removeEventListener("visibilitychange", see);
};
