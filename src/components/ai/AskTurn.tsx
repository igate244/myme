// src/components/ai/AskTurn.tsx — AIとのやりとり1回分（質問の吹き出しと答え）。検索の「AIに聞く」と「自分についてAIに聞く」で同じもの（2026-12-26）
import React from "react";
import type { SelfAnswer } from "../../domain/selfAsk";
import AskNotes from "./AskNotes";
import RichText from "./RichText";
import { ACCENT, chipStyle, LINE, SURFACE, TEXT_MAIN, TEXT_MUTED } from "../uiStyles";

const AiIcon: React.FC = () => (
  <span
    aria-hidden="true"
    style={{
      width: 30,
      height: 30,
      borderRadius: 999,
      flexShrink: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: `${ACCENT}26`,
      border: `1px solid ${ACCENT}66`,
      color: ACCENT,
      fontSize: "0.9rem",
    }}
  >
    ✦
  </span>
);

export const AiBubble: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ display: "flex", gap: 8, alignItems: "flex-start", flexShrink: 0 }}>
    <AiIcon />
    <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: "4px 16px 16px 16px", padding: "10px 13px", minWidth: 0, flex: 1 }}>{children}</div>
  </div>
);

export const UserBubble: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ display: "flex", justifyContent: "flex-end", flexShrink: 0 }}>
    <div
      style={{
        maxWidth: "82%",
        background: `${ACCENT}2b`,
        border: `1px solid ${ACCENT}55`,
        borderRadius: "16px 4px 16px 16px",
        padding: "8px 12px",
        fontSize: "0.9rem",
        color: TEXT_MAIN,
        lineHeight: 1.7,
        overflowWrap: "anywhere",
      }}
    >
      {text}
    </div>
  </div>
);

export interface ShownTurn extends SelfAnswer {
  q: string;
  usage?: { input: number; output: number; yen: number; cached?: number };
  estimate?: number;
}

/** onChoose：AIが聞き返したときの答えを押せる（いちばん新しいやりとりだけ） */
export const AiTurn: React.FC<{ turn: ShownTurn; head?: string; onPickDate: (date: string) => void; onChoose?: (choice: string) => void }> = ({ turn, head, onPickDate, onChoose }) => (
  <>
    <UserBubble text={turn.q} />
    <AiBubble>
      {head && <span style={{ display: "block", fontSize: "0.68rem", color: TEXT_MUTED, marginBottom: 6 }}>{head}</span>}
      <RichText text={turn.answer} />
      {onChoose && turn.asking && (turn.choices?.length ?? 0) > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          {turn.choices?.map((c) => (
            <button key={c} type="button" onClick={() => onChoose(c)} style={{ ...chipStyle(false), color: ACCENT, whiteSpace: "normal", textAlign: "left" }}>
              {c}
            </button>
          ))}
        </div>
      )}
      {turn.dates.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10, paddingTop: 8, borderTop: `1px solid ${LINE}` }}>
          <span style={{ fontSize: "0.7rem", color: TEXT_MUTED }}>もとにした日記</span>
          {turn.dates.slice(0, 12).map((d) => (
            <button key={d} type="button" onClick={() => onPickDate(d)} style={{ background: "transparent", border: "none", padding: 0, color: ACCENT, fontSize: "0.74rem" }}>
              {d.replaceAll("-", "/")} ›
            </button>
          ))}
        </div>
      )}
      <AskNotes answer={turn} usage={turn.usage} estimate={turn.estimate} />
    </AiBubble>
  </>
);
