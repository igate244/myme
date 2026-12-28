// src/components/Fab.tsx — 右下の丸い「＋」（全ページ共通の入力ボタン。2026-12-22 本人「丸にプラスで統一、もう少し小さく」）
import React from "react";
import { MicIcon } from "./home/parts";
import { ACCENT, LINE_2, lit, LIT_TEXT, NAV_HEIGHT, SOLID } from "./uiStyles";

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
      ...lit,
      border: "none",
      boxShadow: "0 8px 20px -6px rgba(0,0,0,0.6)",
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

/** 「＋」のすぐ上の「話す」。金の塗りは「＋」だけにして、こちらは暗い面に金の絵（日記の画面。2026-12-28 本人「日記のところにも音声入力直で開けるボタン欲しい」） */
export const VoiceFab: React.FC<{ onClick: () => void; label: string }> = ({ onClick, label }) => (
  <button
    type="button"
    aria-label={label}
    className="hide-on-kb"
    onClick={onClick}
    style={{
      position: "fixed",
      right: 18,
      bottom: `calc(${NAV_HEIGHT + 16 + 50 + 12}px + env(safe-area-inset-bottom))`,
      width: 50,
      height: 50,
      borderRadius: 999,
      background: SOLID,
      border: `1px solid ${LINE_2}`,
      boxShadow: "0 8px 20px -6px rgba(0,0,0,0.6)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: 0,
      zIndex: 150,
    }}
  >
    <MicIcon color={ACCENT} size={22} />
  </button>
);

export default Fab;
