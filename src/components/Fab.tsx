// src/components/Fab.tsx — 右下の丸い「＋」（全ページ共通の入力ボタン。2026-12-22 本人「丸にプラスで統一、もう少し小さく」）
import React from "react";
import { barGlass, IS_A, IS_C, lit, LIT_TEXT, NAV_HEIGHT } from "./uiStyles";

const Fab: React.FC<{ onClick: () => void; label: string }> = ({ onClick, label }) => (
  <button
    type="button"
    aria-label={label}
    className="hide-on-kb"
    onClick={onClick}
    style={{
      position: "fixed",
      right: 18,
      bottom: `calc(${NAV_HEIGHT + 16}px + env(safe-area-inset-bottom))`,
      width: 50,
      height: 50,
      borderRadius: 999,
      ...barGlass,
      ...(IS_A ? {} : lit),
      ...(IS_C ? { border: "none", boxShadow: "0 8px 20px -6px rgba(0,0,0,0.6)" } : { backgroundColor: IS_A ? undefined : "rgba(42,39,36,0.94)" }),
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: 0,
      zIndex: 150,
    }}
  >
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 3v14M3 10h14" stroke={LIT_TEXT} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  </button>
);

export default Fab;
