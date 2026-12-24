// src/hooks/useTarget.ts — 検索で選んだものを、その画面で開く（2026-12-25）
//
// 検索が setTarget してから画面を開く。画面は読み込みが済んだ（ready）ところで受け取って、その1件を開く。
// もうその画面にいるとき（ToDoの検索でToDoを選んだとき）も、その場で受け取る。
import { useEffect, useState } from "react";
import type { HitTarget } from "../domain/search";
import { onTarget, takeTarget } from "../navigation";

export const useTarget = (types: ReadonlyArray<HitTarget["type"]>, ready: boolean, open: (target: HitTarget) => void): void => {
  const [asked, setAsked] = useState(0);
  useEffect(() => onTarget(() => setAsked((n) => n + 1)), []);
  useEffect(() => {
    if (!ready) return;
    const t = takeTarget(types);
    if (t) open(t);
    // 開き方（open）は毎回作り直されるが、受け取るのは「頼まれたとき・読み込みが済んだとき」だけでいい
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, ready]);
};
