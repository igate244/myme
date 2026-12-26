// src/components/ask/openAsk.ts — どの画面からでも「AIに聞く」を開く（出すのは App の AskHost）
export interface AskOpen {
  /** talk＝聞く画面、list＝前の質問の一覧 */
  to: "talk" | "list";
  /** 検索で入れていた言葉。質問の欄に入れておく（聞くのは本人が押してから） */
  words?: string;
}
type Listener = (o: AskOpen) => void;
const listeners = new Set<Listener>();

export const openAsk = (o: AskOpen = { to: "talk" }): void => listeners.forEach((fn) => fn(o));
export const onAskOpen = (fn: Listener): (() => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
