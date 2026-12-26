// src/components/home/HomeSection.tsx — 開いたら最初に出る画面（2026-12-26 本人の案のダッシュボード → 同じ日に「写真の案」へ作り直し）
//
// 上から、写真（本人が選んだ1枚）・調子・ToDo・買い物メモ・残高・知ると遺す。スマホの1画面に入るように、どれも要点だけ（くわしくは押した先）。
// 用事が無い日も下が空かないように、先の ToDo を出す。右下の＋は置かない（足すのは欄の中から）。
import React from "react";
import { useToday } from "../../hooks/useToday";
import type { OpenFn } from "../../navigation";
import ShopMemo from "../todo/ShopMemo";
import { ACCENT, contentMaxWidth, outerStyle, scrollAreaStyle, TEXT_MUTED } from "../uiStyles";
import BalanceCard from "./BalanceCard";
import HeroCard from "./HeroCard";
import MoodRow from "./MoodRow";
import { homeRow, Icon } from "./parts";
import TodayTodos from "./TodayTodos";

/** 半分の大きさのタイル（2026-12-26 本人「COREと手紙はタイルを横並べに」。名前も本人が「知る｜遺す」を選んだ）。手紙の中身や宛先は出さない */
const Tile: React.FC<{ title: string; sub: string; onClick: () => void; children: React.ReactNode }> = ({ title, sub, onClick, children }) => (
  <button type="button" onClick={onClick} style={{ ...homeRow, minWidth: 0, gap: 12, padding: "10px 14px" }}>
    <Icon color={ACCENT} size={22}>
      {children}
    </Icon>
    <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
      <strong style={{ fontSize: "0.9rem", lineHeight: 1.3 }}>{title}</strong>
      <span style={{ fontSize: "0.72rem", lineHeight: 1.3, color: TEXT_MUTED, whiteSpace: "nowrap" }}>{sub}</span>
    </span>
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
          <TodayTodos today={today} onOpen={onOpen} />
          <ShopMemo />
          <BalanceCard onOpen={onOpen} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Tile title="知る" sub="自分の説明書" onClick={() => onOpen("jibun")}>
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
            </Tile>
            <Tile title="遺す" sub="未来への手紙" onClick={() => onOpen("jibun", "legacy")}>
              <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
              <path d="M4.5 7.5L12 13l7.5-5.5" />
            </Tile>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HomeSection;
