// src/components/ai/useGeminiKey.ts — Gemini の APIキー（本人が設定に貼ったもの。無ければ空）
import { useCallback } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { geminiKeyQ } from "../../store/queries";
import { useLive } from "../../store/useLive";

export const useGeminiKey = (): { key: string; loaded: boolean; save: (k: string) => Promise<void> } => {
  const store = useLifeStore();
  const live = useLive(geminiKeyQ);
  const save = useCallback((k: string) => store.saveGeminiKey(k.trim()), [store]);
  return { key: live.data ?? "", loaded: !live.loading, save };
};
