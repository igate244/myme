// src/hooks/useToday.ts — 「今日」の日付（端末の時計＝日本時間）。日をまたいだら自動で変わる（2026-12-21）
//
// アプリを開いたまま夜を越すと、画面の「今日」が前の日のまま残り、朝に日記を開くと昨日の日付になっていた。
// アプリに戻ってきたとき・1分ごとに測り直す。backMs はアプリを裏に置いていた時間（戻ってきたとき）。
import { useEffect, useRef, useState } from "react";
import { todayString } from "../components/strategy/common";

export const useToday = (onReturn?: (today: string, backMs: number) => void): string => {
  const [today, setToday] = useState(todayString);
  const hiddenAt = useRef<number | null>(null);
  const cb = useRef(onReturn);
  cb.current = onReturn;
  useEffect(() => {
    const check = (): void => setToday((cur) => (cur === todayString() ? cur : todayString()));
    const onVis = (): void => {
      if (document.visibilityState === "hidden") {
        hiddenAt.current = Date.now();
        return;
      }
      check();
      const away = hiddenAt.current === null ? 0 : Date.now() - hiddenAt.current;
      hiddenAt.current = null;
      cb.current?.(todayString(), away);
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", check);
    const timer = setInterval(check, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", check);
      clearInterval(timer);
    };
  }, []);
  return today;
};
