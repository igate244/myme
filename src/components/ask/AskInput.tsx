// src/components/ask/AskInput.tsx — 「AIに聞く」の静かな入力欄と印（MYME と sukulog で同じもの。ここから MYME の記録には、つながない）
import React from "react";
import { Icon } from "../home/parts";
import { ACCENT, LINE_2, TEXT_MAIN, TEXT_MUTED } from "../uiStyles";

export const BookIcon: React.FC<{ color?: string }> = ({ color = TEXT_MUTED }) => (
  <Icon color={color} size={19}>
    <path d="M4 5.5c3-1.3 5.6-1.2 8 .6 2.4-1.8 5-1.9 8-.6v13c-3-1.3-5.6-1.2-8 .6-2.4-1.8-5-1.9-8-.6z" />
    <path d="M12 6.1v13" />
  </Icon>
);

const field: React.CSSProperties = { display: "flex", alignItems: "center", border: `1px solid ${LINE_2}`, borderRadius: 23, background: "transparent", minHeight: 46, boxSizing: "border-box" };
const square: React.CSSProperties = { width: 46, height: 44, padding: 0, border: "none", background: "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };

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
