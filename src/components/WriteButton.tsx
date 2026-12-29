// src/components/WriteButton.tsx — 右下の「＋」と、何を書くかを選ぶシート（年表・じぶん・これから で共通）
import React, { useState } from "react";
import { useBackClose } from "../hooks/useBackClose";
import Fab from "./Fab";
import type { NewIntent } from "../navigation";
import type { SectionView } from "../views";
import { modalOverlayStyle, modalContentStyle, sectionTitleStyle, secondaryButtonStyle, LINE, TEXT_MAIN, TEXT_MUTED } from "./uiStyles";

export type WriteChoice = { intent: NewIntent; label: string; desc: string; view: SectionView | "home"; tab?: string };

export const WRITE_CHOICES: WriteChoice[] = [
  { intent: "todo", label: "ToDo", desc: "近いうちに", view: "home" },
  { intent: "diary", label: "今日の日記", desc: "日記", view: "hibi" },
  // 年表は「私の年表」と「子どもの成長」に分けたので、書くものも分ける（2026-12-29）
  { intent: "life", label: "出来事", desc: "私の年表", view: "timeline" },
  { intent: "growth", label: "子どもの記録", desc: "子どもの成長", view: "timeline" },
  { intent: "work", label: "子どもの作品", desc: "絵・工作・作文の写真", view: "timeline" },
  { intent: "bucket", label: "やりたいこと", desc: "VISION", view: "korekara" },
  { intent: "letter", label: "未来への手紙", desc: "遺す", view: "jibun", tab: "legacy" },
  { intent: "favorite", label: "好き・苦手", desc: "知る", view: "jibun" },
  { intent: "truth", label: "見つけた真理", desc: "知る", view: "jibun" },
  { intent: "quote", label: "刺さった言葉", desc: "知る", view: "jibun" },
];

/** first：いちばん上に出すもの（その画面でよく書くもの）。only：これだけを出す（子どもの成長では、子どものことだけ） */
const WriteButton: React.FC<{ onPick: (c: WriteChoice) => void; first?: NewIntent[]; only?: WriteChoice[]; title?: string }> = ({ onPick, first = [], only, title = "何を残す？" }) => {
  const rank = (c: WriteChoice): number => (first.includes(c.intent) ? first.indexOf(c.intent) : first.length);
  const choices = only ?? [...WRITE_CHOICES].sort((a, b) => rank(a) - rank(b));
  const [open, setOpen] = useState(false);
  useBackClose(open, () => setOpen(false));
  return (
    <>
      <Fab label="書く" onClick={() => setOpen(true)} />
      {open && (
        <div style={modalOverlayStyle} onClick={() => setOpen(false)}>
          <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
            <h3 style={sectionTitleStyle}>{title}</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
              {choices.map((c) => (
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
