// src/components/jibun/Sheets.tsx — じぶんの下から出る入力（質問に答える・ひと言を直す）
import React, { useEffect, useRef, useState } from "react";
import type { Answer, Question } from "../../domain/selfQA";
import { useBackClose } from "../../hooks/useBackClose";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import { modalOverlayStyle, modalContentStyle, textareaStyle, primaryButtonStyle, secondaryButtonStyle, TEXT_SUB, TEXT_MUTED, ACCENT, LINE } from "../uiStyles";

export const Shell: React.FC<{ onClose: () => void; children: React.ReactNode }> = ({ onClose, children }) => {
  const box = useKeyboardViewport();
  useBackClose(true, onClose);
  return (
    <div style={{ ...modalOverlayStyle, ...box }} onClick={onClose}>
      <div style={{ ...modalContentStyle, display: "flex", flexDirection: "column", gap: 12 }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
};

const linkBtn: React.CSSProperties = { background: "transparent", border: "none", color: ACCENT, padding: "4px 0", fontSize: "0.82rem", textAlign: "left" };

/** 質問に答える（1枚ずつ。「保存して次へ」で次の空いている質問へ） */
export const QuestionSheet: React.FC<{
  question: Question;
  answer?: Answer;
  position: string;
  hasNext: boolean;
  onSave: (mine: string | undefined, next: boolean) => void;
  onSkip?: () => void;
  onClose: () => void;
}> = ({ question, answer, position, hasNext, onSave, onSkip, onClose }) => {
  const [text, setText] = useState(answer?.mine ?? "");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setText(answer?.mine ?? "");
    ref.current?.focus();
  }, [question.id, answer?.mine]);
  return (
    <Shell onClose={onClose}>
      <span style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>{position}</span>
      <span style={{ fontSize: "1.1rem", fontWeight: 700, lineHeight: 1.5 }}>{question.text}</span>
      <textarea ref={ref} value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="一言でいい" style={{ ...textareaStyle, minHeight: 84 }} />
      {answer?.ai && (
        <div style={{ border: `1px dashed ${LINE}`, borderRadius: 12, padding: "8px 12px" }}>
          <span style={{ display: "block", fontSize: "0.7rem", color: TEXT_MUTED }}>AIが日記から読んだ下書き</span>
          <span style={{ display: "block", fontSize: "0.9rem", color: TEXT_SUB, lineHeight: 1.7 }}>{answer.ai}</span>
          <button type="button" onClick={() => setText(answer.ai!)} style={linkBtn}>
            これを使って直す
          </button>
        </div>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        {hasNext && (
          <button type="button" onClick={() => onSave(text.trim() || undefined, true)} style={{ ...primaryButtonStyle, flex: 2 }}>
            保存して次へ
          </button>
        )}
        <button type="button" onClick={() => onSave(text.trim() || undefined, false)} style={hasNext ? { ...secondaryButtonStyle, flex: 1 } : primaryButtonStyle}>
          保存
        </button>
      </div>
      {onSkip && hasNext && (
        <button type="button" onClick={onSkip} style={{ ...linkBtn, color: TEXT_MUTED, textAlign: "center" }}>
          この質問はとばす
        </button>
      )}
    </Shell>
  );
};

/** ひと言でいうと を自分で直す */
export const SummarySheet: React.FC<{ value?: string; onSave: (v: string | undefined) => void; onClose: () => void }> = ({ value, onSave, onClose }) => {
  const [text, setText] = useState(value ?? "");
  return (
    <Shell onClose={onClose}>
      <span style={{ fontSize: "1.05rem", fontWeight: 700 }}>ひと言でいうと</span>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder="パッと「どんな人？」と聞かれたら" autoFocus style={{ ...textareaStyle, minHeight: 140 }} />
      <button type="button" onClick={() => onSave(text.trim() || undefined)} style={primaryButtonStyle}>
        保存
      </button>
    </Shell>
  );
};
