// src/components/body/metrics.tsx — からだの項目（歩数・睡眠・心拍…）ごとの、値の出し方
import { RATING_LABELS, formatClock, formatMinutes } from "../../domain/body";
import type { BodyDay, RoomSample, RoomSummary } from "../../domain/body";
import { phoneUntil, type PhoneMap } from "../../domain/phone";
import type { SleepScore } from "../../domain/sleepScore";
import type { RatingMap } from "../../infrastructure/bodyRemote";
import { SLEEP_TARGET, STEPS_TARGET } from "./charts";

/** 項目の値を出すときに使う、日ごとの付け足しデータ */
export type Ctx = { ratings: RatingMap; room: Record<string, RoomSummary>; samples: RoomSample[]; scores: Record<string, SleepScore>; phone: PhoneMap };

export type MetricKey = "steps" | "sleep" | "sleepScore" | "deepPct" | "sleepHr" | "spo2" | "kcal" | "roomTemp" | "roomHum" | "rating" | "phone";
/** 上のタブ。睡眠に関わる項目（睡眠時間・深い睡眠・心拍・血中酸素・室温・湿度）は「睡眠」の1ページにまとめてある */
export type Period = "day" | "week" | "month" | "year" | "analysis";
/** 「日」の中で見る項目。睡眠（睡眠・部屋・血中酸素…）と活動（歩数・カロリー・運動）はそれぞれ1ページにまとめてある */
export type Item = "all" | "sleep" | "activity" | "rating";

export type Metric = {
  key: MetricKey;
  label: string;
  unit: string;
  value: (d: BodyDay, c: Ctx) => number | null;
  /** 数字の見せ方（1日の値・平均など） */
  text: (v: number) => string;
  /** その日の補足（行の右側・大きい数字の下） */
  sub: (d: BodyDay, c: Ctx) => string;
  /** 大きい数字の下だけ、別の補足にするとき */
  tileSub?: (d: BodyDay, c: Ctx) => string;
  /** 棒の高さの基準（最大値の下限）と、棒の下限（0 以外にしたい項目だけ） */
  scaleMax: number;
  floor: number;
  /** 縦軸の上端（省略すると、きりのいい数に切り上げる） */
  top?: (max: number) => number;
  /** 縦軸の目盛り（省略すると、下・真ん中・上） */
  ticks?: number[];
  /** 基準線（あれば縦軸の目盛りに入れ、色つきの線で引く） */
  target?: number;
  /** 縦軸の数字の出し方（省略すると text と同じ） */
  axis?: (v: number) => string;
};

const METRICS: Metric[] = [
  {
    key: "steps",
    label: "歩数",
    unit: "歩",
    value: (d) => d.steps,
    text: (v) => Math.round(v).toLocaleString("ja-JP"),
    sub: (d) => (d.kcalActive == null ? "" : `活動 ${d.kcalActive.toLocaleString("ja-JP")} kcal`),
    scaleMax: STEPS_TARGET * 1.5,
    floor: 0,
    target: STEPS_TARGET,
  },
  {
    key: "sleep",
    label: "睡眠",
    unit: "",
    value: (d) => d.sleepMin,
    text: (v) => formatMinutes(Math.round(v)),
    sub: (d, c) => {
      const r = c.room[d.date];
      const t = d.sleepStartMs === null ? "" : `${formatClock(d.sleepStartMs)}〜${formatClock(d.sleepEndMs)}`;
      return r ? `${t}　${r.tempAvg.toFixed(1)}℃ ${Math.round(r.humAvg)}%` : t;
    },
    scaleMax: 480,
    floor: 0,
    top: (max) => Math.max(540, Math.ceil(max / 60) * 60), // 基準線の7:00と近すぎないよう、最低9:00
    target: SLEEP_TARGET,
  },
  {
    key: "sleepScore",
    label: "睡眠の点",
    unit: "点",
    value: (d, c) => c.scores[d.date]?.total ?? null,
    text: (v) => String(Math.round(v)),
    // 配点が合っているかを見比べられるように、その日の調子を横に出す
    sub: (d, c) => (c.ratings[d.date] ? `調子 ${RATING_LABELS[c.ratings[d.date]]}` : ""),
    scaleMax: 100,
    floor: 0,
    top: () => 100,
    ticks: [0, 50, 100],
  },
  {
    key: "deepPct",
    label: "深い睡眠の割合",
    unit: "%",
    value: (d) => (d.deepMin !== null && d.sleepMin !== null && d.sleepMin > 0 ? (d.deepMin / d.sleepMin) * 100 : null),
    text: (v) => String(Math.round(v)),
    sub: (d) => (d.deepMin !== null ? `深い ${formatMinutes(d.deepMin)}` : ""),
    scaleMax: 40,
    floor: 0,
  },
  {
    key: "sleepHr",
    label: "睡眠中心拍",
    unit: "回/分",
    value: (d) => d.hrSleepAvg,
    text: (v) => String(Math.round(v)),
    sub: (d) => (d.hrSleepMin != null ? `最低 ${d.hrSleepMin}` : ""),
    scaleMax: 80,
    floor: 30, // 40〜70 台の差が見えるよう、30 からの高さにする
  },
  {
    key: "spo2",
    label: "血中酸素",
    unit: "%",
    value: (d) => d.spo2Avg,
    text: (v) => (Math.round(v * 10) / 10).toFixed(1),
    sub: (d) => (d.spo2Min !== null ? `最低 ${Math.round(d.spo2Min)}%` : ""),
    scaleMax: 100,
    floor: 80, // 90% 台の差が見えるよう、80% からの高さにする
    axis: (v) => String(Math.round(v)),
  },
  {
    key: "kcal",
    label: "カロリー",
    unit: "kcal",
    value: (d) => d.kcalActive,
    text: (v) => Math.round(v).toLocaleString("ja-JP"),
    sub: (d) => (d.kcalTotal == null ? "" : `総 ${d.kcalTotal.toLocaleString("ja-JP")}`),
    scaleMax: 1,
    floor: 0,
  },
  {
    key: "roomTemp",
    label: "室温",
    unit: "℃",
    value: (d, c) => c.room[d.date]?.tempAvg ?? null,
    text: (v) => v.toFixed(1),
    sub: (d, c) => {
      const r = c.room[d.date];
      return r ? `${r.tempMin.toFixed(1)}〜${r.tempMax.toFixed(1)}` : "";
    },
    scaleMax: 30,
    floor: 10, // 睡眠中の室温の差が見えるよう、10℃ からの高さにする
    axis: (v) => String(Math.round(v)),
  },
  {
    key: "roomHum",
    label: "湿度",
    unit: "%",
    value: (d, c) => c.room[d.date]?.humAvg ?? null,
    text: (v) => String(Math.round(v)),
    sub: (d, c) => (c.room[d.date] ? `室温 ${c.room[d.date].tempAvg.toFixed(1)}℃` : ""),
    scaleMax: 100,
    floor: 0,
  },
  {
    key: "rating",
    label: "調子",
    unit: "",
    value: (d, c) => c.ratings[d.date] ?? null,
    text: (v) => (Number.isInteger(v) ? RATING_LABELS[v] : (Math.round(v * 10) / 10).toFixed(1)),
    sub: () => "",
    scaleMax: 3,
    floor: 0,
    top: () => 3,
    ticks: [1, 2, 3],
    axis: (v) => RATING_LABELS[v] ?? "",
  },
  {
    // 目標や基準線は付けない（多い少ないを決めつけない）
    key: "phone",
    label: "スマホ",
    unit: "",
    value: (d, c) => c.phone[d.date]?.totalMin ?? null,
    text: (v) => formatMinutes(Math.round(v)),
    sub: (d, c) => {
      const p = c.phone[d.date];
      return p ? phoneUntil(p) || (p.apps[0]?.name ?? "") : "";
    },
    tileSub: (d, c) => (c.phone[d.date] ? phoneUntil(c.phone[d.date]) : ""), // アプリはすぐ下に並ぶ
    scaleMax: 240,
    floor: 0,
    top: (max) => Math.max(240, Math.ceil(max / 120) * 120),
  },
];

/** 1段目：見る時間の幅 */
export const VIEW_PERIODS: { key: Period; label: string }[] = [
  { key: "day", label: "日" },
  { key: "week", label: "週" },
  { key: "month", label: "月" },
  { key: "year", label: "年" },
  { key: "analysis", label: "分析" },
];
/** 2段目（「日」のときだけ）：見る項目 */
export const ITEM_TABS: { key: Item; label: string }[] = [
  { key: "all", label: "すべて" },
  { key: "sleep", label: "睡眠" },
  { key: "activity", label: "活動" },
  { key: "rating", label: "調子" },
];

/** 活動ページの中で切り替える項目 */
export const ACTIVITY_ITEMS: { key: MetricKey; label: string }[] = [
  { key: "steps", label: "歩数" },
  { key: "kcal", label: "カロリー" },
  { key: "phone", label: "スマホ" },
];

export const metricOf = (key: MetricKey): Metric => METRICS.find((m) => m.key === key) as Metric;

/** 睡眠ページの中で切り替える項目と、ボタンの名前 */
export const SLEEP_ITEMS: { key: MetricKey; label: string }[] = [
  { key: "sleep", label: "睡眠時間" },
  { key: "sleepScore", label: "点" },
  { key: "deepPct", label: "深い睡眠" },
  { key: "sleepHr", label: "心拍" },
  { key: "roomTemp", label: "室温" },
  { key: "roomHum", label: "湿度" },
  { key: "spo2", label: "血中酸素" },
];

export const PERIODS: { n: number; label: string }[] = [
  { n: 7, label: "7日" },
  { n: 30, label: "30日" },
  { n: 90, label: "90日" },
  { n: 100000, label: "全部" },
];
