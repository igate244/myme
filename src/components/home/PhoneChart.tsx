// src/components/home/PhoneChart.tsx — ホームの睡眠の点の下の、スマホの使用時間の14日分（2026-12-27 本人「スクリーンタイムも睡眠の下に同じ粒度でトレンドにして」）
//
// 多い少ないの線や色は付けない（使いすぎの判定はしない）。棒の上の数字は、14本並ぶ幅に入るように時間だけ（3.2 = 3時間12分）。
import React from "react";
import { formatDayLabel, formatMinutes } from "../../domain/body";
import { phoneAverage, phoneChartTop, phoneUntil, useText, type PhoneMap } from "../../domain/phone";
import type { ReadState } from "../hibi/BodyRow";
import TrendCard, { DAYS, trendDates } from "./TrendCard";

const hours = (min: number): string => (min >= 600 ? String(Math.round(min / 60)) : (min / 60).toFixed(1));

/** からだの記録も使用時間も、まだ1つも無い人には出さない */
const PhoneChart: React.FC<{ today: string; phone: PhoneMap; state: ReadState; hasBody: boolean; onOpen: (date: string) => void }> = ({ today, phone, state, hasBody, onOpen }) => {
  const none = Object.keys(phone).length === 0;
  if (none && !hasBody) return null;
  const dates = trendDates(today);
  const values = dates.map((d) => phone[d]?.totalMin ?? null);
  const top = phoneChartTop(Math.max(0, ...values.map((v) => v ?? 0)));
  const average = phoneAverage(dates.map((d) => phone[d]));
  return (
    <TrendCard
      title="スマホの使用時間"
      icon={
        <>
          <rect x="7" y="3" width="10" height="18" rx="2.5" />
          <path d="M11 17.8h2" />
        </>
      }
      note={average ? `${average.days}日の平均 ${formatMinutes(average.min)}` : undefined}
      dates={dates}
      values={values}
      top={top}
      ticks={[0, top / 2, top]}
      tickText={(v) => (v === 0 ? "0" : `${v / 60}時間`)}
      barText={hours}
      aria={(d, v) => `${formatDayLabel(d)}のスマホ ${v === null ? "記録なし" : useText(v)}${v !== null && phoneUntil(phone[d]) ? `（${phoneUntil(phone[d])}）` : ""}`}
      empty={!none ? `この${DAYS}日は、届いた記録がない` : state === "reading" ? "読み込み中…" : state === "failed" ? "いまは読めなかった。電波のある所で開き直してみて" : "まだ届いていない。中継アプリを開いて「今すぐ同期」を押すと出る"}
      onOpen={onOpen}
    />
  );
};

export default PhoneChart;
