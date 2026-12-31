// src/family/ui.tsx — 家族用アプリの、大きめの部品
import React from "react";
import { Check, pickPaint } from "../components/PickChip";
import { LINE_2, LIT_TEXT, TEXT_MUTED, TEXT_SUB, lit, modalContentStyle, modalOverlayStyle } from "../components/uiStyles";

/** いちばん大事な1つのボタン */
export const bigButton: React.CSSProperties = { ...lit, color: LIT_TEXT, border: "none", borderRadius: 999, minHeight: "3.2rem", width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "8px 18px", fontSize: "1.05rem", fontWeight: 600 };
export const quietButton: React.CSSProperties = { width: "100%", background: "none", border: "none", padding: "14px 0 4px", color: TEXT_SUB, fontSize: "0.92rem" };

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

export const Pencil: React.FC = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
    <path d="M4 20l1-4.2L16.3 4.5a1.8 1.8 0 0 1 2.6 0l.6.6a1.8 1.8 0 0 1 0 2.6L8.2 19z" />
    <path d="M14.5 6.4l3.1 3.1" />
  </svg>
);

export const Camera: React.FC = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 8.5h3.2L9 6h6l1.8 2.5H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z" />
    <circle cx="12" cy="13.3" r="3.4" />
  </svg>
);
