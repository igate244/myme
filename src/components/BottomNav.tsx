// src/components/BottomNav.tsx — 下のタブ（ホーム／日記／年表／VISION／資産）。ToDoの全部と「知る」「遺す」はホームの中、からだは日記の中から開く（2026-12-26 本人と決めた並び）
import React from "react";
import { ACCENT, barGlass, IS_A, IS_C, lit, LIT_TEXT, STROKE, TEXT_MAIN, TEXT_MUTED } from "./uiStyles";

export type NavKey = "home" | "hibi" | "timeline" | "korekara" | "money";

const ITEMS: Array<{ key: NavKey; label: string; icon: React.ReactNode }> = [
  {
    key: "home",
    label: "ホーム",
    icon: (
      <>
        <path d="M4 11.5L12 4.5l8 7" />
        <path d="M6.5 10v9.5h11V10" />
        <path d="M10 19.5v-5h4v5" />
      </>
    ),
  },
  {
    key: "hibi",
    label: "日記",
    icon: (
      <>
        <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
        <path d="M8 8.5h8M8 12.5h8M8 16.5h5" />
      </>
    ),
  },
  {
    key: "timeline",
    label: "年表",
    icon: <path d="M6 3v18M6 6h11M6 12h8M6 18h12" />,
  },
  {
    key: "korekara",
    label: "VISION",
    icon: <path d="M5 21V4h11l-2 4 2 4H5" />,
  },
  {
    key: "money",
    label: "資産",
    icon: (
      <>
        <path d="M3.5 20.5h17M4 15.5l5-5 4 3.5 7-8.5" />
        <path d="M15.5 5.5H20V10" />
      </>
    ),
  },
];

/** joined：ホームでは、すぐ上の「AIに聞く」と1枚の続きに見せる */
const BottomNav: React.FC<{ active: NavKey; joined?: boolean; onSelect: (key: NavKey) => void }> = ({ active, joined, onSelect }) => (
  <>
    {!IS_A && <div aria-hidden="true" className="hide-on-kb nav-fade" />}
    <nav
      className="hide-on-kb"
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: `calc(${IS_A ? 12 : 8}px + env(safe-area-inset-bottom))`,
        margin: "0 auto",
        width: "calc(100% - 24px)",
        maxWidth: 560,
        boxSizing: "border-box",
        zIndex: 200,
        ...barGlass,
        borderRadius: IS_A ? 999 : joined ? "0 0 26px 26px" : 26,
        ...(joined && !IS_A ? { borderTop: "none" } : {}),
        height: IS_A ? 62 : 58,
        padding: IS_A ? 5 : 4,
        display: "grid",
        gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
      }}
    >
      {ITEMS.map((it) => {
        const on = it.key === active;
        return (
          <button
            key={it.key}
            type="button"
            onClick={() => onSelect(it.key)}
            aria-current={on ? "page" : undefined}
            style={{
              background: "transparent",
              border: "none",
              borderRadius: IS_A ? 999 : 21,
              padding: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 2,
              color: on ? (IS_A || IS_C ? TEXT_MAIN : LIT_TEXT) : TEXT_MUTED,
              fontSize: "0.66rem",
              lineHeight: 1.3,
              fontWeight: on ? 600 : 400,
              ...(on && !IS_C ? lit : {}),
            }}
          >
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={on ? ACCENT : "currentColor"} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {it.icon}
            </svg>
            {it.label}
          </button>
        );
      })}
    </nav>
  </>
);

export default BottomNav;
