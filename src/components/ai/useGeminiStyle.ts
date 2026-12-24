// src/components/ai/useGeminiStyle.ts — 声で日記の文体（説明書と見本）
import { useCallback } from "react";
import type { DiaryStyle } from "../../domain/aiDiary";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { geminiStyleQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";

export const useGeminiStyle = (): { style: DiaryStyle | null; save: (s: DiaryStyle | null) => Promise<void> } => {
  const store = useLifeStore();
  const style = useLiveOr(geminiStyleQ, null);
  const save = useCallback((s: DiaryStyle | null) => store.saveGeminiStyle(s), [store]);
  return { style, save };
};
