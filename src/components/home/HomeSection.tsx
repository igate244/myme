// src/components/home/HomeSection.tsx — 開いたら最初に出る画面（2026-12-26 本人の案のダッシュボード → 同じ日に「写真の案」へ作り直し）
//
// 上から、写真（本人が選んだ1枚。日記の入口）・調子と昨夜の睡眠・ToDoと買い物メモ・誕生日・睡眠の点・残高（大きめ）・知ると遺す。いちばん下に「AIに聞く」の帯を固定（2026-12-26 夜、3案から本人が選んだ「手もとで聞く」）。スマホの1画面に入るように、どれも要点だけ（くわしくは押した先）。
// 用事が無い日も下が空かないように、先の ToDo を出す。右下の＋は置かない（足すのは欄の中から）。
import React, { useCallback, useState } from "react";
import { useToday } from "../../hooks/useToday";
import { setSleepDate, type OpenFn } from "../../navigation";
import { AskDock, DOCK_HEIGHT } from "../ask/parts";
import { useBodyDays } from "../hibi/BodyRow";
import ShopMemo from "../todo/ShopMemo";
import { ACCENT, contentMaxWidth, LINE, outerStyle, scrollAreaStyle, TEXT_MUTED } from "../uiStyles";
import BalanceCard from "./BalanceCard";
import BirthdayCard from "./BirthdayCard";
import HeroCard from "./HeroCard";
import MoodPanel from "./MoodPanel";
import { homeCard, Icon } from "./parts";
import SleepScoreChart from "./SleepScoreChart";
import TodayTodos from "./TodayTodos";

/** 半分の幅のタイル（名前も、横に2つ並べるこの大きさも本人が選んだ。v2.81 で小さくしたら「前のサイズのほうがいい」）。手紙の中身や宛先は出さない */
const Tile: React.FC<{ title: string; sub: string; onClick: () => void; children: React.ReactNode }> = ({ title, sub, onClick, children }) => (
  <button type="button" onClick={onClick} style={{ ...homeCard, minWidth: 0, display: "flex", alignItems: "center", gap: 12, padding: "10px 14px" }}>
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
  const body = useBodyDays();
  const openSleep = (date: string): void => {
    setSleepDate(date);
    onOpen("body");
  };
  /** 誕生日の「＋準備」：ToDoの欄で書き始める */
  const [prepare, setPrepare] = useState<{ title: string; due: string } | null>(null);
  const prepared = useCallback(() => setPrepare(null), []);
  return (
    <div style={outerStyle}>
      <HeroCard today={today} onOpen={onOpen} />
      <div style={{ ...scrollAreaStyle, padding: "10px 12px" }}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
          <MoodPanel data={body} onSleep={openSleep} />
          <TodayTodos today={today} onOpen={onOpen} prepare={prepare} onPrepared={prepared}>
            <ShopMemo style={{ borderRadius: 0, background: "transparent", borderTop: `1px solid ${LINE}`, margin: "5px 0 -6px" }} />
          </TodayTodos>
          <BirthdayCard today={today} onOpen={onOpen} onPrepare={(title, due) => setPrepare({ title, due })} />
          <SleepScoreChart today={today} data={body} onOpen={openSleep} />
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
      <div className="hide-on-kb" style={{ height: DOCK_HEIGHT, flexShrink: 0 }} />
      <AskDock />
    </div>
  );
};

export default HomeSection;
