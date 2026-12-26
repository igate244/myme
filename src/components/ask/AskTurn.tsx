// src/components/ask/AskTurn.tsx — AIとのやりとり1回分。吹き出しは使わず、日記のページみたいに、質問を見出しにして答えを読む（2026-12-26 本人が選んだ形）
// 答えのもとになった日記は、切り抜きとして下に付ける（押すとその日記）。
import React from "react";
import type { SelfAskRecord } from "../../domain/selfAsk";
import RichText from "../ai/RichText";
import { ACCENT, chipStyle, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import AskNotes from "./AskNotes";

export const slash = (d: string): string => d.replaceAll("-", "/");
const oneLine: React.CSSProperties = { display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };

export const Question: React.FC<{ text: string }> = ({ text }) => <h2 style={{ margin: "0 0 6px", fontSize: "1.1rem", lineHeight: 1.5, fontWeight: 700, color: ACCENT, overflowWrap: "anywhere" }}>{text}</h2>;

const Slip: React.FC<{ date: string; text: string; onClick: () => void }> = ({ date, text, onClick }) => (
  <button type="button" onClick={onClick} style={{ flex: "0 0 auto", width: 168, minHeight: 50, border: "none", borderRadius: 12, background: SURFACE_2, padding: "7px 12px", textAlign: "left", color: TEXT_MAIN }}>
    <span style={{ ...oneLine, fontSize: "0.78rem", fontWeight: 700 }}>{slash(date)}の日記</span>
    <span style={{ ...oneLine, fontSize: "0.74rem", color: TEXT_SUB }}>{text}</span>
  </button>
);

/** head：日付や熟考の印。onChoose：AIが聞き返したときの答えを押せる（いちばん新しいやりとりだけ） */
const AskTurn: React.FC<{ turn: SelfAskRecord; head?: string; diary: (date: string) => string; onPickDate: (date: string) => void; onChoose?: (choice: string) => void }> = ({ turn, head, diary, onPickDate, onChoose }) => (
  <>
    {head && <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED }}>{head}</span>}
    <Question text={turn.q} />
    <RichText text={turn.answer} />
    {onChoose && turn.asking && (turn.choices?.length ?? 0) > 0 && (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
        {turn.choices?.map((c) => (
          <button key={c} type="button" onClick={() => onChoose(c)} style={{ ...chipStyle(false), minHeight: 40, padding: "6px 15px", fontSize: "0.86rem", color: ACCENT, whiteSpace: "normal", textAlign: "left" }}>
            {c}
          </button>
        ))}
      </div>
    )}
    {turn.dates.length > 0 && (
      <div style={{ display: "flex", gap: 8, overflowX: "auto", scrollbarWidth: "none", margin: "10px -16px 2px", padding: "0 16px" }}>
        {turn.dates.slice(0, 12).map((d) => (
          <Slip key={d} date={d} text={diary(d)} onClick={() => onPickDate(d)} />
        ))}
      </div>
    )}
    <AskNotes answer={turn} usage={turn.usage} estimate={turn.estimate} />
  </>
);

export default AskTurn;
