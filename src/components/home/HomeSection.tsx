// src/components/home/HomeSection.tsx — 開いたら最初に出る画面（2026-12-26 本人の案。「開いた時に、今日の日記を書く欄と、ToDoの欄と、下の方にお金の推移」）
//
// 上から、今日の日記・今日のToDo・残高の線・CORE。スマホの1画面に入るように、どれも要点だけ（くわしくは押した先）。右下の＋は置かない（足すのは欄の中から）。
import React from "react";
import { useToday } from "../../hooks/useToday";
import type { OpenFn } from "../../navigation";
import SearchButton from "../search/SearchButton";
import { ACCENT, contentMaxWidth, fixedHeaderStyle, outerStyle, pageTitleStyle, scrollAreaStyle, secondaryButtonStyle, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import BalanceCard from "./BalanceCard";
import DiaryCard from "./DiaryCard";
import { Chevron, homeRow, Icon } from "./parts";
import TodayTodos from "./TodayTodos";

const WEEK = "日月火水木金土";

const HomeSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const today = useToday(); // 開いたまま日をまたいでも、今日に変わる
  const d = new Date(`${today}T00:00:00`);
  return (
    <div style={outerStyle}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", alignItems: "center", gap: 8 }}>
          <h1 style={{ ...pageTitleStyle, flex: 1, whiteSpace: "nowrap" }}>
            {d.getMonth() + 1}月{d.getDate()}日<span style={{ fontSize: "0.9rem", fontWeight: 500, color: TEXT_SUB }}>（{WEEK[d.getDay()]}）</span>
          </h1>
          <SearchButton />
          <button type="button" onClick={() => onOpen("settings")} style={{ ...secondaryButtonStyle, padding: "4px 12px", fontSize: "0.8rem" }}>
            設定
          </button>
        </div>
      </div>
      <div style={{ ...scrollAreaStyle, padding: 12 }}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
          <DiaryCard today={today} onOpen={onOpen} />
          <TodayTodos today={today} onOpen={onOpen} />
          <BalanceCard onOpen={onOpen} />
          <button type="button" onClick={() => onOpen("jibun")} style={homeRow}>
            <Icon color={ACCENT}>
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
            </Icon>
            <strong style={{ fontSize: "0.92rem" }}>CORE</strong>
            <span style={{ flex: 1, minWidth: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>自分の説明書</span>
            <Chevron />
          </button>
        </div>
      </div>
    </div>
  );
};

export default HomeSection;
