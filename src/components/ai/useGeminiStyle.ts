// src/components/ai/useGeminiStyle.ts — 声で日記の文体（説明書と見本）。設定に保存したもの
import { useCallback, useEffect, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { DiaryStyle } from "../../domain/aiDiary";

let cached: DiaryStyle | null | undefined;
const listeners = new Set<() => void>();

export const useGeminiStyle = (): { style: DiaryStyle | null; save: (s: DiaryStyle | null) => Promise<void> } => {
  const store = useLifeStore();
  const [, setTick] = useState(0);
  useEffect(() => {
    const on = (): void => setTick((t) => t + 1);
    listeners.add(on);
    if (cached === undefined) {
      store.getGeminiStyle().then(
        (s) => {
          cached = s;
          listeners.forEach((fn) => fn());
        },
        (e: unknown) => console.error(e),
      );
    }
    return () => {
      listeners.delete(on);
    };
  }, [store]);
  const save = useCallback(
    async (s: DiaryStyle | null) => {
      await store.saveGeminiStyle(s);
      cached = s;
      listeners.forEach((fn) => fn());
    },
    [store],
  );
  return { style: cached ?? null, save };
};
