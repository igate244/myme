// src/components/BottomNav.tsx — 下のタブ（やること／年表／これから／じぶん／日々）。からだは日々の中から開く。2026-12-19 見た目C、12-20 やること追加・一番左に
import React from "react";
import { BG_COLOR, LINE, NAV_HEIGHT, TEXT_MAIN, TEXT_MUTED, ACCENT } from "./uiStyles";

export type NavKey = "home" | "timeline" | "jibun" | "korekara" | "hibi";

const ITEMS: Array<{ key: NavKey; label: string; icon: React.ReactNode }> = [
  {
    key: "home",
    label: "ToDo",
    icon: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M8.5 12.2l2.4 2.4 4.6-5" />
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
    key: "jibun",
    label: "CORE",
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
      </>
    ),
  },
];

const BottomNav: React.FC<{ active: NavKey; onSelect: (key: NavKey) => void }> = ({ active, onSelect }) => (
  <nav
    className="hide-on-kb"
    style={{
      position: "fixed",
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 200,
      background: BG_COLOR,
      borderTop: `1px solid ${LINE}`,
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
