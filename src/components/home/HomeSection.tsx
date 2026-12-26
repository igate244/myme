// src/components/home/HomeSection.tsx — 開いたら最初に出る画面（2026-12-26 本人の案のダッシュボード → 同じ日に「写真の案」へ作り直し）
//
// 上から、写真（本人が選んだ1枚。日記の入口）・調子・ToDoと買い物メモ・残高と知ると遺す。いちばん下に「AIに聞く」の帯を固定（2026-12-26 夜、3案から本人が選んだ「手もとで聞く」）。スマホの1画面に入るように、どれも要点だけ（くわしくは押した先）。
// 用事が無い日も下が空かないように、先の ToDo を出す。右下の＋は置かない（足すのは欄の中から）。
import React from "react";
import { useToday } from "../../hooks/useToday";
import type { OpenFn } from "../../navigation";
import { AskDock, DOCK_HEIGHT } from "../ask/parts";
import ShopMemo from "../todo/ShopMemo";
import { ACCENT, contentMaxWidth, LINE, outerStyle, scrollAreaStyle } from "../uiStyles";
import BalanceCard from "./BalanceCard";
import HeroCard from "./HeroCard";
import MoodRow from "./MoodRow";
import { homeCard, Icon } from "./parts";
import TodayTodos from "./TodayTodos";

/** 小さなタイル（名前は本人が「知る｜遺す」を選んだ。残高の右に並べる）。手紙の中身や宛先は出さない */
const Tile: React.FC<{ title: string; label: string; onClick: () => void; children: React.ReactNode }> = ({ title, label, onClick, children }) => (
  <button type="button" aria-label={label} onClick={onClick} style={{ ...homeCard, minWidth: 56, padding: "8px 4px", borderRadius: 16, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3 }}>
    <Icon color={ACCENT} size={21}>
      {children}
    </Icon>
    <span style={{ fontSize: "0.78rem", fontWeight: 600, lineHeight: 1.3 }}>{title}</span>
  </button>
);

const HomeSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const today = useToday(); // 開いたまま日をまたいでも、今日に変わる
  return (
    <div style={outerStyle}>
      <HeroCard today={today} onOpen={onOpen} />
      <div style={{ ...scrollAreaStyle, padding: "10px 12px" }}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
          <MoodRow today={today} />
          <TodayTodos today={today} onOpen={onOpen}>
            <ShopMemo style={{ borderRadius: 0, background: "transparent", borderTop: `1px solid ${LINE}`, margin: "5px 0 -6px" }} />
          </TodayTodos>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto auto", gap: 8 }}>
            <BalanceCard onOpen={onOpen} />
            <Tile title="知る" label="知る（自分の説明書）" onClick={() => onOpen("jibun")}>
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
            </Tile>
            <Tile title="遺す" label="遺す（未来への手紙）" onClick={() => onOpen("jibun", "legacy")}>
              <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
              <path d="M4.5 7.5L12 13l7.5-5.5" />
            </Tile>
          </div>
        </div>
      </div>
      <div className="hide-on-kb" style={{ height: DOCK_HEIGHT, flexShrink: 0 }} />
      <AskDock />
    </div>
  );
};

export default HomeSection;
