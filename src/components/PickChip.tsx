// src/components/PickChip.tsx — 記録を書く所の「えらぶボタン」（だれの・いつ・印・関係する人。VISION のやりたいこと・手紙も）
//
// 本人「人ごとに色つけなくていいから、選択していることがもう少しわかりやすくして」（2026-12-30）。
// 選んだものは金の塗り＋こい文字。何個でも選べる所（many）は、チェックの印も付く（色だけに頼らない）。
// 印が付いても幅は変えない（押すたびに、となりが動いたり、段が増えたりしないように）。
import React from "react";
import { LINE_2, TEXT_SUB, pickedGold } from "./uiStyles";

export const Check: React.FC<{ size?: number; style?: React.CSSProperties }> = ({ size = 11, style }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, ...style }}>
    <path d="M2 6.6 4.8 9.2 10 3.2" />
  </svg>
);

/** 選んだ・選んでいないの塗り */
export const pickPaint = (on: boolean): React.CSSProperties =>
  on ? { ...pickedGold, border: "1px solid transparent", fontWeight: 600 } : { background: "transparent", border: `1px solid ${LINE_2}`, color: TEXT_SUB, fontWeight: 400 };

type Props = { on: boolean; many?: boolean; onClick: () => void; expanded?: boolean; children: React.ReactNode };

const PickChip: React.FC<Props> = ({ on, many, onClick, expanded, children }) => (
  <button
    type="button"
    aria-pressed={on}
    aria-expanded={expanded}
    onClick={onClick}
    style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4, flexShrink: 0, minHeight: 34, padding: many ? (on ? "7px 6.5px" : "7px 14px") : "7px 13px", borderRadius: 999, fontSize: "0.84rem", lineHeight: 1.3, whiteSpace: "nowrap", cursor: "pointer", ...pickPaint(on) }}
  >
    {many && on && <Check />}
    {children}
  </button>
);

export default PickChip;
