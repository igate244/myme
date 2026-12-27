// src/components/home/TrendCard.tsx — ホームの14日分の棒の枠（睡眠の点とスマホの使用時間で同じ形）。題名を押すと詳しいページ、棒を押すとその日
import React from "react";
import { shiftDate } from "../../domain/body";
import { BarChart } from "../body/charts";
import { SECTION_COLORS, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Chevron, homeCard, Icon } from "./parts";

/** 棒の上に数字を書ける幅で、週末を2回見くらべられる日数 */
export const DAYS = 14;
export const trendDates = (today: string): string[] => Array.from({ length: DAYS }, (_, i) => shiftDate(today, i - DAYS + 1));

type Props = {
  title: string;
  icon: React.ReactNode;
  /** 題名の右の小さい字（平均） */
  note?: string;
  dates: string[];
  /** 記録の無い日は null。棒を出さずに下の線だけにする（0に見せない） */
  values: Array<number | null>;
  top: number;
  ticks: number[];
  tickText: (v: number) => string;
  /** 棒の上の数字 */
  barText: (v: number) => string;
  aria: (date: string, v: number | null) => string;
  /** 14日とも記録が無いときに、棒の代わりに出す文 */
  empty: string;
  onOpen: (date: string) => void;
};

const TrendCard: React.FC<Props> = ({ title, icon, note, dates, values, top, ticks, tickText, barText, aria, empty, onOpen }) => {
  const latest = dates.filter((_, i) => values[i] !== null).at(-1);
  return (
    <section aria-label={title} style={{ ...homeCard, padding: "0 16px 10px" }}>
      <button type="button" onClick={() => onOpen(latest ?? dates[dates.length - 1])} style={{ display: "flex", alignItems: "center", gap: 7, width: "100%", minHeight: 42, padding: 0, background: "transparent", border: "none", color: TEXT_MAIN, textAlign: "left" }}>
        <Icon color={SECTION_COLORS.body} size={17}>
          {icon}
        </Icon>
        <strong style={{ fontSize: "0.92rem", whiteSpace: "nowrap" }}>{title}</strong>
        <span style={{ flex: 1, textAlign: "right", fontSize: "0.76rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>{note}</span>
        <Chevron />
      </button>
      {!latest ? (
        <div style={{ fontSize: "0.8rem", color: TEXT_SUB, padding: "2px 0 4px" }}>{empty}</div>
      ) : (
        <BarChart
          floor={0}
          top={top}
          ticks={ticks}
          tickText={tickText}
          plotH={54}
          gap={3}
          bars={dates.map((d, i) => {
            const v = values[i];
            return { key: d, v, label: v === null ? undefined : barText(v), on: d === latest, aria: aria(d, v), onClick: () => onOpen(d) };
          })}
        >
          <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: `repeat(${dates.length}, minmax(0, 1fr))`, gap: 3, marginTop: 5, fontSize: "0.6rem", lineHeight: 1.2, textAlign: "center", color: TEXT_MUTED }}>
            {dates.map((d) => (
              <span key={d} style={{ whiteSpace: "nowrap", color: d === latest ? TEXT_MAIN : undefined }}>
                {Number(d.slice(8))}
              </span>
            ))}
          </div>
        </BarChart>
      )}
    </section>
  );
};

export default TrendCard;
