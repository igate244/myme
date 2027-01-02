// src/components/ask/parts.tsx — 「AIに聞く」の小さな部品：ホームの下の帯、静かな入力欄、印
// 本人「AIに聞くボタンの主張が強すぎなのでもっと静かな自然な感じにして」（2026-12-26）：塗りの帯や濃いボタンは使わず、細い線の1行だけ。
import React from "react";
import { Icon } from "../home/parts";
import { barGlass, LINE, NAV_HEIGHT, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { BookIcon } from "./AskInput";
import { openAsk } from "./openAsk";

export const PastIcon: React.FC<{ color?: string }> = ({ color = TEXT_MUTED }) => (
  <Icon color={color} size={20}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Icon>
);

const square: React.CSSProperties = { width: 46, height: 44, padding: 0, border: "none", background: "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };

/** ホームの下の帯の高さ（下のタブのすぐ上に続けて置く） */
export const DOCK_HEIGHT = 48;

/** ホームの「AIに聞く」。押すと聞く画面、右の時計は前の質問。下のタブと1つの続きに見せるので、境目の線は引かない（中身は上のはしで背景にとけていく） */
export const AskDock: React.FC = () => (
  <div
    className="hide-on-kb"
    style={{
      position: "fixed",
      left: 0,
      right: 0,
      bottom: `calc(${NAV_HEIGHT - 2}px + env(safe-area-inset-bottom))`,
      margin: "0 auto",
      width: "calc(100% - 24px)",
      maxWidth: 560,
      boxSizing: "border-box",
      zIndex: 190,
      ...barGlass,
      borderRadius: "26px 26px 0 0",
      borderBottom: `1px solid ${LINE}`,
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
