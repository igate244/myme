// src/components/home/SleepScoreChart.tsx — ホームの誕生日の下の、睡眠の点の14日分（2026-12-27 本人の希望）。題名を押すと詳しいページ、棒を押すとその日
import React from "react";
import { formatDayLabel, shiftDate } from "../../domain/body";
import { BarChart } from "../body/charts";
import type { BodyView } from "../hibi/BodyRow";
import { SECTION_COLORS, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Chevron, homeCard, Icon } from "./parts";

/** 棒の上に点を書ける幅で、週末を2回見くらべられる日数 */
const DAYS = 14;

/** 点の無い日は、棒を出さずに下の線だけにする（0点に見せない）。からだの記録がまだ1つも無い人には出さない */
const SleepScoreChart: React.FC<{ today: string; data: BodyView; onOpen: (date: string) => void }> = ({ today, data, onOpen }) => {
  if (data.body.length === 0) return null;
  const dates = Array.from({ length: DAYS }, (_, i) => shiftDate(today, i - DAYS + 1));
  const values = dates.map((d) => data.scores[d]?.total ?? null);
  const known = values.filter((v): v is number => v !== null);
  const latest = dates.filter((_, i) => values[i] !== null).at(-1) ?? today;
  return (
    <section aria-label="睡眠の点" style={{ ...homeCard, padding: "0 16px 10px" }}>
      <button type="button" onClick={() => onOpen(latest)} style={{ display: "flex", alignItems: "center", gap: 7, width: "100%", minHeight: 42, padding: 0, background: "transparent", border: "none", color: TEXT_MAIN, textAlign: "left" }}>
        <Icon color={SECTION_COLORS.body} size={17}>
          <path d="M20 14.2A8.2 8.2 0 119.8 4a6.6 6.6 0 0010.2 10.2z" />
        </Icon>
        <strong style={{ fontSize: "0.92rem" }}>睡眠の点</strong>
        <span style={{ flex: 1, textAlign: "right", fontSize: "0.76rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>{known.length > 0 && `${DAYS}日の平均 ${Math.round(known.reduce((a, b) => a + b, 0) / known.length)}`}</span>
        <Chevron />
      </button>
      {known.length === 0 ? (
        <div style={{ fontSize: "0.8rem", color: TEXT_SUB, padding: "2px 0 4px" }}>この{DAYS}日は、点を出せる睡眠の記録がない</div>
      ) : (
        <BarChart
          floor={0}
          top={100}
          ticks={[0, 50, 100]}
          tickText={String}
          plotH={54}
          gap={3}
          bars={dates.map((d, i) => ({ key: d, v: values[i], label: values[i] === null ? undefined : String(values[i]), on: d === latest, aria: `${formatDayLabel(d)}の睡眠 ${values[i] === null ? "点なし" : `${values[i]}点`}`, onClick: () => onOpen(d) }))}
        >
          <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: `repeat(${DAYS}, minmax(0, 1fr))`, gap: 3, marginTop: 5, fontSize: "0.6rem", lineHeight: 1.2, textAlign: "center", color: TEXT_MUTED }}>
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

export default SleepScoreChart;
