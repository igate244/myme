// src/family/ui.tsx — 家族用アプリの、大きめの部品
import React from "react";
import { Check, pickPaint } from "../components/PickChip";
import { LINE_2, LIT_TEXT, TEXT_MUTED, TEXT_SUB, lit, modalContentStyle, modalOverlayStyle } from "../components/uiStyles";

/** いちばん大事な1つのボタン */
export const bigButton: React.CSSProperties = { ...lit, color: LIT_TEXT, border: "none", borderRadius: 999, minHeight: "3.2rem", width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "8px 18px", fontSize: "1.05rem", fontWeight: 600 };
export const quietButton: React.CSSProperties = { width: "100%", background: "none", border: "none", padding: "14px 0 4px", color: TEXT_SUB, fontSize: "0.92rem" };

/** 右下の丸い「＋」。MYME と同じ形（2026-12-31 本人「MYMEみたいに書くじゃなくて＋とかでもいいし！」） */
export const AddButton: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
  <button type="button" aria-label={label} className="hide-on-kb" onClick={onClick} style={{ ...lit, position: "fixed", right: "max(18px, calc(50vw - 290px))", bottom: "calc(24px + env(safe-area-inset-bottom))", width: 58, height: 58, padding: 0, border: "none", borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 8px 20px -6px rgba(0,0,0,0.6)", zIndex: 150 }}>
    <svg width="23" height="23" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 3v14M3 10h14" stroke={LIT_TEXT} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  </button>
);

/** えらぶボタン（大きめ） */
export const Pick: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode; wide?: boolean; /** 何個でも選べる所。選んだものに、チェックの印も付く */ many?: boolean }> = ({ on, onClick, children, wide, many }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    style={{ position: "relative", flex: wide ? "1 1 0" : "none", minWidth: 0, minHeight: "2.7rem", padding: "6px 16px", borderRadius: wide ? 16 : 999, fontSize: "0.95rem", overflowWrap: "anywhere", ...pickPaint(on) }}
  >
    {many && on && <Check style={{ position: "absolute", top: 5, right: 7 }} />}
    {children}
  </button>
);

/** 下から出る面 */
export const Sheet: React.FC<{ label: string; onClose: () => void; children: React.ReactNode }> = ({ label, onClose, children }) => (
  <div style={modalOverlayStyle} onClick={onClose}>
    <div role="dialog" aria-label={label} style={{ ...modalContentStyle, borderRadius: "24px 24px 0 0", padding: "24px 20px calc(20px + env(safe-area-inset-bottom))" }} onClick={(e) => e.stopPropagation()}>
      {children}
    </div>
  </div>
);

export const small: React.CSSProperties = { fontSize: "0.84rem", lineHeight: 1.7, color: TEXT_MUTED };
export const roundButton: React.CSSProperties = { background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 999, color: TEXT_SUB, padding: "0 16px", minHeight: "2.4rem", fontSize: "0.86rem", whiteSpace: "nowrap", flexShrink: 0 };

/** アイコン（額に入った芽）。public の PNG と同じ形 */
export const Mark: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden="true" style={{ display: "block", borderRadius: size * 0.23 }}>
    <defs>
      <linearGradient id="mark-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#2d2823" />
        <stop offset="1" stopColor="#12100e" />
      </linearGradient>
      <linearGradient id="mark-line" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#efd6b3" />
        <stop offset="1" stopColor="#cda673" />
      </linearGradient>
    </defs>
    <rect width="96" height="96" fill="url(#mark-bg)" />
    <g fill="none" stroke="url(#mark-line)" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round">
      <rect x="21" y="20" width="54" height="56" rx="8" />
      <path d="M48 65 V46" stroke="#dcbd90" />
      <path d="M48 50 C48 40 40 35 31.5 35.5 C32 45 39 50.5 48 50 Z" fill="#e4c59c" fillOpacity=".22" />
      <path d="M48 45 C48 36 55 30.5 64 31 C64 40 57.5 45.5 48 45 Z" fill="#e4c59c" fillOpacity=".22" />
    </g>
  </svg>
);
