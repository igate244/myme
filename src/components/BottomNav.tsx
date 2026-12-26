// src/components/BottomNav.tsx — 下のタブ（ホーム／日記／年表／VISION／資産）。ToDoの全部と「知る」「遺す」はホームの中、からだは日記の中から開く（2026-12-26 本人と決めた並び）
import React from "react";
import { BG_COLOR, LINE, NAV_HEIGHT, TEXT_MAIN, TEXT_MUTED, ACCENT } from "./uiStyles";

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

/** joined：ホームでは、すぐ上の「AIに聞く」の帯と続きに見えるように、上の線を出さない */
const BottomNav: React.FC<{ active: NavKey; joined?: boolean; onSelect: (key: NavKey) => void }> = ({ active, joined, onSelect }) => (
  <nav
    className="hide-on-kb"
    style={{
      position: "fixed",
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 200,
      background: BG_COLOR,
      borderTop: `1px solid ${joined ? BG_COLOR : LINE}`,
      paddingBottom: "env(safe-area-inset-bottom)",
    }}
  >
    <div style={{ maxWidth: 600, margin: "0 auto", height: NAV_HEIGHT, display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))" }}>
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
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 3,
              color: on ? TEXT_MAIN : TEXT_MUTED,
              fontSize: "0.7rem",
              fontWeight: on ? 800 : 500,
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={on ? ACCENT : "currentColor"} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {it.icon}
            </svg>
            {it.label}
          </button>
        );
      })}
    </div>
  </nav>
);

export default BottomNav;
