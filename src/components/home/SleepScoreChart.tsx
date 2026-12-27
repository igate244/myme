// src/components/home/SleepScoreChart.tsx — ホームの誕生日の下の、睡眠の点の14日分（2026-12-27 本人の希望）
import React from "react";
import { formatDayLabel } from "../../domain/body";
import type { BodyView } from "../hibi/BodyRow";
import TrendCard, { DAYS, trendDates } from "./TrendCard";

/** からだの記録がまだ1つも無い人には出さない */
const SleepScoreChart: React.FC<{ today: string; data: BodyView; onOpen: (date: string) => void }> = ({ today, data, onOpen }) => {
  if (data.body.length === 0) return null;
  const dates = trendDates(today);
  const values = dates.map((d) => data.scores[d]?.total ?? null);
  const known = values.filter((v): v is number => v !== null);
  return (
    <TrendCard
      title="睡眠の点"
      icon={<path d="M20 14.2A8.2 8.2 0 119.8 4a6.6 6.6 0 0010.2 10.2z" />}
      note={known.length > 0 ? `${DAYS}日の平均 ${Math.round(known.reduce((a, b) => a + b, 0) / known.length)}` : undefined}
      dates={dates}
      values={values}
      top={100}
      ticks={[0, 50, 100]}
      tickText={String}
      barText={String}
      aria={(d, v) => `${formatDayLabel(d)}の睡眠 ${v === null ? "点なし" : `${v}点`}`}
      empty={`この${DAYS}日は、点を出せる睡眠の記録がない`}
      onOpen={onOpen}
    />
  );
};

export default SleepScoreChart;
