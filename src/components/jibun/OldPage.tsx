// src/components/jibun/OldPage.tsx — 「知る」の奥の「前からの記録」
// 質問の答え・価値観・真理・苦手なもの・ひと言でいうと など、前に書いたものの入口。消さずに、ここから今まで通り開いて直せる（2027-01-03、表に出すのは好きな〇〇だけにした）
import React from "react";
import { QUESTIONS, type BoxId, type SelfQA } from "../../domain/selfQA";
import { MenuCard } from "../likes/Pages";
import { TEXT_MUTED } from "../uiStyles";

/** 前からの記録の中で開くもの（BoxId は質問の箱） */
export type OldBox = BoxId | "summary" | "values" | "truths" | "dislikes" | "inputs";
export const OLD_TITLES: Record<OldBox, string> = {
  summary: "ひと言でいうと",
  values: "大事にしている価値観",
  truths: "見つけた真理",
  dislikes: "苦手なもの",
  inputs: "読んだ本とインプット",
  likes: "好きにまつわる答え",
  thinking: "考え方の答え",
  strengths: "強みと弱みの答え",
  manual: "取扱説明書",
};

const OldPage: React.FC<{ qa: SelfQA; truths: number; dislikes: number; onBox: (box: OldBox) => void; onProfile: () => void; onReview: () => void; onLetters: () => void }> = ({ qa, truths, dislikes, onBox, onProfile, onReview, onLetters }) => {
  const count = (n: number): string | undefined => (n > 0 ? String(n) : undefined);
  const answers = (b: BoxId): string | undefined => count(QUESTIONS.filter((q) => q.box === b && (qa.answers[q.id]?.mine ?? qa.answers[q.id]?.ai)).length);
  const row = (box: OldBox, side?: string): { label: string; side?: string; onClick: () => void } => ({ label: OLD_TITLES[box], side, onClick: () => onBox(box) });
  const last = qa.history?.at(-1);
  return (
    <>
      <MenuCard rows={[row("summary"), row("values", count(qa.values.length)), row("truths", count(truths)), row("dislikes", count(dislikes)), row("inputs")]} />
      <MenuCard rows={[row("thinking", answers("thinking")), row("strengths", answers("strengths")), row("manual", answers("manual")), row("likes", answers("likes")), { label: "自己分析", onClick: onProfile }]} />
      <MenuCard rows={[{ label: "答えを見直して残す", side: last ? last.date.replaceAll("-", "/") : undefined, onClick: onReview }, { label: "未来への手紙", onClick: onLetters }]} />
      <p style={{ fontSize: "0.8rem", color: TEXT_MUTED, lineHeight: 1.8, margin: "4px 8px" }}>
        検索と「AIに聞く」には、今まで通り出る。
        <br />
        刺さった言葉は「好きな言葉」に一緒に並ぶ。
      </p>
    </>
  );
};

export default OldPage;
