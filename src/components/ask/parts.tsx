// src/components/ask/parts.tsx — 「AIに聞く」の小さな部品：ホームの下の帯、静かな入力欄、印
// 本人「AIに聞くボタンの主張が強すぎなのでもっと静かな自然な感じにして」（2026-12-26）：塗りの帯や濃いボタンは使わず、細い線の1行だけ。
import React from "react";
import { Icon } from "../home/parts";
import { ACCENT, barGlass, IS_A, LINE, LINE_2, NAV_HEIGHT, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { openAsk } from "./openAsk";

export const BookIcon: React.FC<{ color?: string }> = ({ color = TEXT_MUTED }) => (
  <Icon color={color} size={19}>
    <path d="M4 5.5c3-1.3 5.6-1.2 8 .6 2.4-1.8 5-1.9 8-.6v13c-3-1.3-5.6-1.2-8 .6-2.4-1.8-5-1.9-8-.6z" />
    <path d="M12 6.1v13" />
  </Icon>
);
export const PastIcon: React.FC<{ color?: string }> = ({ color = TEXT_MUTED }) => (
  <Icon color={color} size={20}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Icon>
);

const field: React.CSSProperties = { display: "flex", alignItems: "center", border: `1px solid ${LINE_2}`, borderRadius: 23, background: "transparent", minHeight: 46, boxSizing: "border-box" };
const square: React.CSSProperties = { width: 46, height: 44, padding: 0, border: "none", background: "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };

/** ホームの下の帯の高さ（下のタブのすぐ上に続けて置く） */
export const DOCK_HEIGHT: number = IS_A ? 56 : 48;

/** ホームの「AIに聞く」。押すと聞く画面、右の時計は前の質問。下のタブと1つの続きに見せるので、境目の線は引かない（中身は上のはしで背景にとけていく） */
export const AskDock: React.FC = () => (
  <div
    className="hide-on-kb"
    style={{
      position: "fixed",
      left: 0,
      right: 0,
      bottom: IS_A ? `calc(${NAV_HEIGHT + 6}px + env(safe-area-inset-bottom))` : `calc(${NAV_HEIGHT - 2}px + env(safe-area-inset-bottom))`,
      margin: "0 auto",
      width: "calc(100% - 24px)",
      maxWidth: 560,
      boxSizing: "border-box",
      zIndex: 190,
      ...barGlass,
      borderRadius: IS_A ? 999 : "26px 26px 0 0",
      ...(IS_A ? {} : { borderBottom: `1px solid ${LINE}` }),
    }}
  >
      <div style={{ display: "flex", alignItems: "center", height: 46 }}>
        <button
          type="button"
          onClick={() => openAsk()}
          style={{ flex: 1, minWidth: 0, height: 44, border: "none", background: "transparent", padding: "0 0 0 15px", display: "flex", alignItems: "center", gap: 10, textAlign: "left", fontSize: "0.92rem", color: TEXT_SUB, whiteSpace: "nowrap" }}
        >
          <BookIcon />
          AIに聞く
        </button>
        <button type="button" aria-label="前の質問" onClick={() => openAsk({ to: "list" })} style={square}>
          <PastIcon />
        </button>
      </div>
  </div>
);

/** 聞く画面の入力欄。送る矢印は、文字を入れたときだけ出る */
export const AskInput: React.FC<{ value: string; placeholder: string; focus: boolean; can: boolean; onChange: (v: string) => void; onSend: () => void }> = ({ value, placeholder, focus, can, onChange, onSend }) => (
  <div style={{ ...field, alignItems: "flex-end" }}>
    <textarea
      aria-label="AIに聞くこと"
      value={value}
      placeholder={placeholder}
      autoFocus={focus}
      rows={1}
      onChange={(e) => onChange(e.target.value)}
      style={
        {
          flex: 1,
          minWidth: 0,
          boxSizing: "border-box",
          border: "none",
          outline: "none",
          resize: "none",
          background: "transparent",
          color: TEXT_MAIN,
          fontSize: "1rem",
          lineHeight: 1.6,
          padding: "10px 0 10px 17px",
          fieldSizing: "content",
          maxHeight: "8.2em",
        } as React.CSSProperties
      }
    />
    {value.trim() ? (
      <button type="button" aria-label="聞く" disabled={!can} onClick={onSend} style={square}>
        <Icon color={ACCENT} size={21}>
          <path d="M12 19V6M6 11.5L12 5.5l6 6" />
        </Icon>
      </button>
    ) : (
      <span style={{ width: 17, flexShrink: 0 }} />
    )}
  </div>
);
