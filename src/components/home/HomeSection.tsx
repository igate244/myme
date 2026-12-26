// src/components/home/HomeSection.tsx — 開いたら最初に出る画面（2026-12-26 本人の案のダッシュボード → 同じ日に「写真の案」へ作り直し）
//
// 上から、写真（本人が選んだ1枚）・調子・ToDo・買い物メモ・残高・CORE。スマホの1画面に入るように、どれも要点だけ（くわしくは押した先）。
// 用事が無い日も下が空かないように、先の ToDo を出す。右下の＋は置かない（足すのは欄の中から）。
import React from "react";
import { useToday } from "../../hooks/useToday";
import type { OpenFn } from "../../navigation";
import ShopMemo from "../todo/ShopMemo";
import { ACCENT, contentMaxWidth, outerStyle, scrollAreaStyle, TEXT_MAIN, TEXT_MUTED } from "../uiStyles";
import BalanceCard from "./BalanceCard";
import HeroCard from "./HeroCard";
import MoodRow from "./MoodRow";
import { Chevron, Icon } from "./parts";
import TodayTodos from "./TodayTodos";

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
          <button type="button" onClick={() => onOpen("jibun")} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "8px 6px", color: TEXT_MAIN }}>
            <Icon color={ACCENT}>
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
            </Icon>
            <strong style={{ fontSize: "0.88rem" }}>CORE</strong>
            <span style={{ flex: 1, minWidth: 0, fontSize: "0.76rem", color: TEXT_MUTED }}>自分の説明書</span>
            <Chevron />
          </button>
        </div>
      </div>
    </div>
  );
};

export default HomeSection;
