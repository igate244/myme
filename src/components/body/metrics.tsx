// src/components/body/metrics.tsx — からだの画面で共通に使うもの：3つのタブと、「推移」に1つ足して見られる項目の出し方
import type { BodyDay, RoomSample, RoomSummary } from "../../domain/body";
import type { PhoneSkip } from "../../domain/appKind";
import type { Condition } from "../../domain/condition";
import type { DayRatings } from "../../domain/dayRating";
import type { DayGoals } from "../../domain/dayGoals";
import type { PhoneMap } from "../../domain/phone";
import type { SleepScore } from "../../domain/sleepScore";
import type { RatingMap } from "../../infrastructure/bodyRemote";

/** 日ごとの付け足しデータ */
export type Ctx = { ratings: RatingMap; room: Record<string, RoomSummary>; samples: RoomSample[]; scores: Record<string, SleepScore>; phone: PhoneMap; conditions: Record<string, Condition>; skip: PhoneSkip; goals: DayGoals; dayRatings: DayRatings };

export type Period = "day" | "trend" | "analysis";
export const VIEW_PERIODS: { key: Period; label: string }[] = [
  { key: "day", label: "今日" },
  { key: "trend", label: "推移" },
  { key: "analysis", label: "分析" },
];

export type MetricKey = "kcal" | "deepPct" | "sleepHr" | "spo2" | "roomTemp" | "roomHum";
export type Metric = {
  key: MetricKey;
  label: string;
  unit: string;
  value: (d: BodyDay, c: Ctx) => number | null;
  text: (v: number) => string;
  /** 縦軸の下と、上の最低 */
  floor: number;
  scaleMax: number;
};

const count = (v: number): string => Math.round(v).toLocaleString("ja-JP");
/** 並びはボタンの順。floor は、差が見えるように0より上から始めるものがある */
export const METRICS: Metric[] = [
  { key: "kcal", label: "カロリー", unit: "kcal", value: (d) => d.kcalActive, text: count, floor: 0, scaleMax: 1 },
  { key: "deepPct", label: "深い睡眠", unit: "%", value: (d) => (d.deepMin !== null && d.sleepMin !== null && d.sleepMin > 0 ? (d.deepMin / d.sleepMin) * 100 : null), text: count, floor: 0, scaleMax: 40 },
  { key: "sleepHr", label: "心拍", unit: "", value: (d) => d.hrSleepAvg, text: count, floor: 30, scaleMax: 80 },
  { key: "spo2", label: "血中酸素", unit: "%", value: (d) => d.spo2Avg, text: count, floor: 80, scaleMax: 100 },
  { key: "roomTemp", label: "室温", unit: "℃", value: (d, c) => c.room[d.date]?.tempAvg ?? null, text: (v) => v.toFixed(1), floor: 10, scaleMax: 30 },
  { key: "roomHum", label: "湿度", unit: "%", value: (d, c) => c.room[d.date]?.humAvg ?? null, text: count, floor: 0, scaleMax: 100 },
];
export const metricOf = (key: MetricKey): Metric => METRICS.find((m) => m.key === key) as Metric;
