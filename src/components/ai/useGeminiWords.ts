// src/components/ai/useGeminiWords.ts — 声で日記の単語帳（名前や地名の書き方）。設定に保存した言葉＋家族の名前（自動）
import { useCallback, useEffect, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";

let cachedWords: string[] | null = null;
let cachedFamily: string[] | null = null;
const listeners = new Set<() => void>();

export const useGeminiWords = (): { words: string[]; family: string[]; all: string[]; save: (w: string[]) => Promise<void> } => {
  const store = useLifeStore();
  const [, setTick] = useState(0);

  useEffect(() => {
    const on = (): void => setTick((t) => t + 1);
    listeners.add(on);
    if (cachedWords === null) {
      store.getGeminiWords().then(
        (w) => {
          cachedWords = w;
          listeners.forEach((fn) => fn());
        },
        (e: unknown) => console.error(e),
      );
    }
    if (cachedFamily === null) {
      store.getFamilyMembers().then(
        (m) => {
          cachedFamily = m.map((x) => x.name.trim()).filter(Boolean);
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
    async (w: string[]) => {
      const next = [...new Set(w.map((x) => x.trim()).filter(Boolean))];
      await store.saveGeminiWords(next);
      cachedWords = next;
      listeners.forEach((fn) => fn());
    },
    [store],
  );

  const words = cachedWords ?? [];
  const family = cachedFamily ?? [];
  return { words, family, all: [...new Set([...family, ...words])], save };
};
