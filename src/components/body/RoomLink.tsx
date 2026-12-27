// src/components/body/RoomLink.tsx — 室温と睡眠（分析の「くわしい数字」の中）
import React from "react";
import { formatMinutes, type BodyDay, type RoomSummary } from "../../domain/body";
import { cardStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { TWO_COLS } from "./charts";
import type { Ctx } from "./metrics";

/** 睡眠中の室温が高めの晩と低めの晩で、睡眠がどう違うか（記録が6晩たまってから出す） */
const RoomLink: React.FC<{ days: BodyDay[]; ctx: Ctx }> = ({ days, ctx }) => {
  const nights = days
    .map((d) => ({ d, r: ctx.room[d.date] }))
    .filter((x): x is { d: BodyDay; r: RoomSummary } => x.r !== undefined && x.d.sleepMin !== null && x.d.sleepMin > 0);
  if (nights.length < 6) {
    return (
      <div style={{ ...cardStyle, marginBottom: 0, fontSize: "0.8rem", color: TEXT_MUTED, lineHeight: 1.7 }}>
        睡眠と室温の関係は、部屋の記録がついた晩が6晩たまると出ます（いま{nights.length}晩）。
      </div>
    );
  }
  const sorted = [...nights].sort((a, b) => a.r.tempAvg - b.r.tempAvg);
  const half = Math.floor(sorted.length / 2);
  const low = sorted.slice(0, half);
  const high = sorted.slice(sorted.length - half);
  const avg = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
  const col = (title: string, xs: typeof nights) => {
    const deep = xs.filter((x) => x.d.deepMin !== null).map((x) => ((x.d.deepMin as number) / (x.d.sleepMin as number)) * 100);
    return (
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>{title}（{xs.length}晩）</div>
        <div style={{ fontSize: "0.82rem", color: TEXT_SUB, marginTop: 2 }}>
          {avg(xs.map((x) => x.r.tempAvg)).toFixed(1)}℃ ／ 湿度 {Math.round(avg(xs.map((x) => x.r.humAvg)))}%
        </div>
        <div style={{ fontSize: "1rem", color: TEXT_MAIN, marginTop: 6 }}>{formatMinutes(Math.round(avg(xs.map((x) => x.d.sleepMin as number))))}</div>
        <div style={{ fontSize: "0.78rem", color: TEXT_SUB, marginTop: 2 }}>深い睡眠 {deep.length === 0 ? "—" : `${Math.round(avg(deep))}%`}</div>
      </div>
    );
  };
  return (
    <div style={{ ...cardStyle, marginBottom: 0 }}>
      <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600, marginBottom: 10 }}>室温と睡眠</div>
      <div style={{ display: "grid", gridTemplateColumns: TWO_COLS, gap: 14 }}>
        {col("低めの晩", low)}
        {col("高めの晩", high)}
      </div>
    </div>
  );
};

export default RoomLink;
