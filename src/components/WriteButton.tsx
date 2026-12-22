// src/components/WriteButton.tsx — 右下の「＋」と、何を書くかを選ぶシート（年表・じぶん・これから で共通）
import React, { useState } from "react";
import { useBackClose } from "../hooks/useBackClose";
import type { NewIntent } from "../navigation";
import type { SectionView } from "../views";
import { modalOverlayStyle, modalContentStyle, sectionTitleStyle, secondaryButtonStyle, LINE, TEXT_MAIN, TEXT_MUTED, ACCENT, NAV_HEIGHT } from "./uiStyles";

export type WriteChoice = { intent: NewIntent; label: string; desc: string; view: SectionView | "home"; tab?: string };

export const WRITE_CHOICES: WriteChoice[] = [
  { intent: "todo", label: "ToDo", desc: "近いうちに", view: "home" },
  { intent: "diary", label: "今日の日記", desc: "日記", view: "hibi" },
  // 出来事と子どもの成長はどちらも年表なので一つに（書く画面の中で切り替える。子どもで絞っているときは成長から開く）
  { intent: "life", label: "出来事・成長", desc: "年表", view: "timeline" },
  { intent: "bucket", label: "やりたいこと", desc: "VISION", view: "korekara" },
  { intent: "letter", label: "未来への手紙", desc: "CORE", view: "jibun", tab: "legacy" },
  { intent: "favorite", label: "好き・苦手", desc: "CORE", view: "jibun", tab: "favorites" },
  { intent: "truth", label: "見つけた真理", desc: "CORE", view: "jibun", tab: "strategy" },
  { intent: "quote", label: "刺さった言葉", desc: "CORE", view: "jibun", tab: "quotes" },
];

const WriteButton: React.FC<{ onPick: (c: WriteChoice) => void }> = ({ onPick }) => {
  const [open, setOpen] = useState(false);
  useBackClose(open, () => setOpen(false));
  return (
    <>
      <button
        type="button"
        aria-label="書く"
        className="hide-on-kb"
        onClick={() => setOpen(true)}
        style={{
          position: "fixed",
          right: 18,
          bottom: `calc(${NAV_HEIGHT + 18}px + env(safe-area-inset-bottom))`,
          width: 58,
          height: 58,
          borderRadius: 999,
          border: "none",
          background: ACCENT,
          color: "#1a160f",
          fontSize: "1.9rem",
          fontWeight: 400,
          lineHeight: 1,
          boxShadow: "0 6px 18px rgba(0,0,0,0.5)",
          zIndex: 150,
        }}
      >
        ＋
      </button>
      {open && (
        <div style={modalOverlayStyle} onClick={() => setOpen(false)}>
          <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
            <h3 style={sectionTitleStyle}>何を残す？</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
              {WRITE_CHOICES.map((c) => (
                <button
                  key={c.intent}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    // シートを閉じる「戻る」が済んでから開く
                    setTimeout(() => onPick(c), 60);
                  }}
                  style={{ textAlign: "left", padding: 12, background: "transparent", border: `1px solid ${LINE}`, borderRadius: 12, color: TEXT_MAIN, minWidth: 0 }}
                >
                  <span style={{ display: "block", fontWeight: 700, fontSize: "0.9rem" }}>{c.label}</span>
                  <span style={{ display: "block", fontSize: "0.7rem", color: TEXT_MUTED, marginTop: 2 }}>{c.desc}</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setOpen(false)} style={{ ...secondaryButtonStyle, width: "100%", marginTop: 12 }}>
              閉じる
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default WriteButton;
