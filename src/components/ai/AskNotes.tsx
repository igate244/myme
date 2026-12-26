// src/components/ai/AskNotes.tsx — AIの答えの下に小さく出す、見たもの・アプリで足した合計・費用（2つの入口で同じもの。2026-12-26）
import React from "react";
import type { SelfAnswer } from "../../domain/selfAsk";
import { TEXT_MUTED, TEXT_SUB, WARN_COLOR } from "../uiStyles";

const line: React.CSSProperties = { display: "block", fontSize: "0.7rem", color: TEXT_MUTED, marginTop: 6, lineHeight: 1.6, overflowWrap: "anywhere" };
export const yenText = (y: number): string => (y < 1 ? y.toFixed(1) : String(Math.round(y)));
const sen = (n: number): string => `${Math.round(n / 1000)}千`;

const AskNotes: React.FC<{ answer: Pick<SelfAnswer, "seen" | "sums" | "doubt">; usage?: { input: number; output: number; yen: number; cached?: number }; estimate?: number }> = ({ answer, usage, estimate }) => (
  <>
    {answer.sums?.map((s) => (
      <span key={s} style={{ ...line, color: TEXT_SUB }}>
        アプリで足した「{s}」
      </span>
    ))}
    {answer.doubt && <span style={{ ...line, color: WARN_COLOR }}>{answer.doubt}</span>}
    {answer.seen && <span style={line}>見たもの：{answer.seen}</span>}
    {usage && (
      <span style={line}>
        今回 約{yenText(usage.yen)}円（読んだ {sen(usage.input)}
        {usage.cached ? `・うち割引 ${sen(usage.cached)}` : ""}・書いた {sen(usage.output)}トークン{estimate !== undefined ? `、目安は${estimate}円` : ""}）
      </span>
    )}
  </>
);

export default AskNotes;
