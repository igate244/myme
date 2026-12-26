// src/components/ask/useAsk.ts — AIに聞くときの共通の土台（記録を全部読む・費用の目安・聞く）。AskHost で使う（2026-12-26）
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { askSelf, estimateSelfAsk, openAsk, type AskBook, type AskMode, type SelfAnswer } from "../../domain/selfAsk";
import type { Turn } from "../../domain/askTalk";
import { askGemini, seenModels, trackUsage, type Usage } from "../../infrastructure/gemini";
import { loadAskRecords } from "../../store/askRecords";
import { getTodayString } from "../../utils/dateUtils";
import { useGeminiKey } from "../ai/useGeminiKey";
import { useGeminiWords } from "../ai/useGeminiWords";

export interface Asked {
  result: SelfAnswer;
  usage: Usage;
  estimate: number;
}

/** active のとき（画面を開いたとき）に記録を読む。開き直すたびに読み直し、それまでは前に読んだ分で答えられる */
export const useAsk = (active: boolean): { key: string; keyLoaded: boolean; ready: boolean; error: string | null; estimate: (mode: AskMode, turns?: Turn[]) => number | null; run: (question: string, mode: AskMode, turns?: Turn[]) => Promise<Asked> } => {
  const { user } = useAuth();
  const store = useLifeStore();
  const { key, loaded } = useGeminiKey();
  const { all: words } = useGeminiWords();
  const [book, setBook] = useState<AskBook | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = getTodayString();
  const uid = user?.uid;

  useEffect(() => {
    if (!uid || !active) return;
    let alive = true;
    setError(null);
    loadAskRecords(store, uid, today).then(
      (r) => {
        if (alive) setBook(openAsk(r));
      },
      (e: unknown) => {
        console.error(e);
        if (alive) setError("記録を読み込めなかった");
      },
    );
    return () => {
      alive = false;
    };
  }, [uid, store, today, active]);

  // 最初の1問の目安は、文字を打つたびに数え直さない
  const yen = useMemo(() => (book ? { normal: estimateSelfAsk(book, "normal", seenModels()), deep: estimateSelfAsk(book, "deep", seenModels()) } : null), [book]);
  const estimate = useCallback((mode: AskMode, turns: Turn[] = []): number | null => (book && turns.length ? estimateSelfAsk(book, mode, seenModels(), turns) : (yen?.[mode] ?? null)), [book, yen]);
  const run = useCallback(
    async (question: string, mode: AskMode, turns: Turn[] = []): Promise<Asked> => {
      if (!book) throw new Error("まだ記録を読んでいる途中");
      // 実際に Gemini が返したトークン数から、今回の費用も出す
      const { result, usage } = await trackUsage(() => askSelf((parts, opts) => askGemini(key, parts, opts), { question, book, words, turns }, mode));
      return { result, usage, estimate: estimateSelfAsk(book, mode, seenModels(), turns) };
    },
    [book, key, words],
  );
  return { key, keyLoaded: loaded, ready: book !== null, error, estimate, run };
};
