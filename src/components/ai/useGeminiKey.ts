// src/components/ai/useGeminiKey.ts — Gemini の APIキーを読む（設定に貼ったもの。無ければ空）
import { useCallback, useEffect, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";

let cached: string | null = null;
const listeners = new Set<(k: string) => void>();

export const useGeminiKey = (): { key: string; loaded: boolean; save: (k: string) => Promise<void> } => {
  const store = useLifeStore();
  const [key, setKey] = useState(cached ?? "");
  const [loaded, setLoaded] = useState(cached !== null);

  useEffect(() => {
    const on = (k: string): void => setKey(k);
    listeners.add(on);
    if (cached === null) {
      store.getGeminiKey().then(
        (k) => {
          cached = k;
          listeners.forEach((fn) => fn(k));
          setLoaded(true);
        },
        (e: unknown) => {
          console.error(e);
          setLoaded(true);
        },
      );
    }
    return () => {
      listeners.delete(on);
    };
  }, [store]);

  const save = useCallback(
    async (k: string) => {
      await store.saveGeminiKey(k.trim());
      cached = k.trim();
      listeners.forEach((fn) => fn(cached ?? ""));
    },
    [store],
  );

  return { key, loaded, save };
};
