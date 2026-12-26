// src/components/money/BalanceCurve.tsx — 残高の線（お金の最初の画面・残高のくわしい画面・ホーム）。2026-12-26
//
// ふだんは月の終わりをつないだ線。なぞっている間は、1日ごとの線も出して、その日の点を打つ。
import React, { useMemo, useRef } from "react";
import { shortYen } from "../../domain/money";
import { lineScale, outline, thin, within, type Spot } from "../../domain/moneyBalance";
import { ACCENT, BG_COLOR, LINE, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { BALANCE_COLOR } from "./common";

const W = 375;
const PAD = 14;
const AXIS = 24;
const time = (d: string): number => Date.parse(d);

/** 横の目もり：1年ちょっとまでは月、それより長ければ年 */
const xMarks = (from: string, to: string): Array<{ at: number; text: string }> => {
  const [y0, y1] = [Number(from.slice(0, 4)), Number(to.slice(0, 4))];
  const months = (y1 - y0) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));
  if (months <= 15) {
    const step = months <= 6 ? 1 : 3;
    return Array.from({ length: months }, (_, i) => i + 1)
      .map((i) => new Date(Date.UTC(y0, Number(from.slice(5, 7)) - 1 + i, 1)))
      .filter((d) => d.getUTCMonth() % step === 0)
      .map((d) => ({ at: d.getTime(), text: `${d.getUTCMonth() + 1}月` }));
  }
  const step = Math.ceil((y1 - y0) / 6);
  return Array.from({ length: y1 - y0 }, (_, i) => y0 + 1 + i).filter((y) => (y1 - y) % step === 0).map((y) => ({ at: Date.UTC(y, 0, 1), text: String(y) }));
};

const pathOf = (points: Spot[], x: (d: string) => number, y: (v: number) => number): string => points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)} ${y(p.value).toFixed(1)}`).join("");

const BalanceCurve: React.FC<{
  list: Spot[];
  /** いまから何か月分か（null はぜんぶ） */
  months: number | null;
  height?: number;
  spot: Spot | null;
  onSpot: (s: Spot | null) => void;
  /** 指を離しても、その日の金額を出したままにする */
  stay?: boolean;
  /** 後ろの色 */
  edge?: string;
}> = ({ list, months, height = 178, spot, onSpot, stay, edge = BG_COLOR }) => {
  const ref = useRef<SVGSVGElement>(null);
  const days = useMemo(() => within(list, months), [list, months]);
  const points = useMemo(() => outline(list, months), [list, months]);
  const daily = useMemo(() => thin(days, 260), [days]);
  const { lo, hi, ticks } = useMemo(() => lineScale(days.map((s) => s.value)), [days]);
  const [first, last] = [days[0], days[days.length - 1]];
  const span = Math.max(1, time(last.date) - time(first.date));
  const at = (t: number): number => PAD + ((t - time(first.date)) / span) * (W - PAD * 2);
  const x = (d: string): number => at(time(d));
  const y = (v: number): number => PAD + (1 - (v - lo) / (hi - lo)) * (height - PAD);
  const path = pathOf(points, x, y);
  const trace = (e: React.PointerEvent): void => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    onSpot(days.reduce((a, b) => (Math.abs(x(b.date) - px) < Math.abs(x(a.date) - px) ? b : a)));
  };
  const end = stay ? undefined : (): void => onSpot(null);
  const dot = spot ?? last;
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${W} ${height + AXIS}`}
      role="img"
      aria-label={`${first.date.replaceAll("-", "/")}から${last.date.replaceAll("-", "/")}までの残高の線`}
      onPointerDown={trace}
      onPointerMove={trace}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      style={{ display: "block", width: "100%", touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none" }}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line x1={0} x2={W} y1={y(t)} y2={y(t)} stroke={LINE} />
          </g>
      ))}
      {xMarks(first.date, last.date).map((m) => (
        <text key={m.at} x={Math.min(W - PAD - 12, Math.max(PAD + 12, at(m.at)))} y={height + 18} textAnchor="middle" fontSize="11" fill={TEXT_MUTED}>{m.text}</text>
      ))}
      <path d={`${path}L${x(last.date).toFixed(1)} ${height}L${PAD} ${height}Z`} fill={BALANCE_COLOR} opacity="0.09" />
      {spot && <path d={pathOf(daily, x, y)} fill="none" stroke={BALANCE_COLOR} strokeWidth="1" strokeLinejoin="round" opacity="0.5" />}
      <path d={path} fill="none" stroke={BALANCE_COLOR} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" opacity={spot ? 0.45 : 1} />
      {spot && <line x1={x(spot.date)} x2={x(spot.date)} y1={PAD} y2={height} stroke={TEXT_SUB} strokeDasharray="3 3" />}
      {/* 金額の目もりは線の上に。重なっても読めるように、まわりを背景の色でふちどる */}
      {ticks.map((t) => (
        <g key={t} fontSize="11">
          <text x={PAD} y={y(t) - 5} fill={edge} stroke={edge} strokeWidth="4" strokeLinejoin="round" aria-hidden="true">{shortYen(t)}</text>
          <text x={PAD} y={y(t) - 5} fill={TEXT_MUTED}>{shortYen(t)}</text>
        </g>
      ))}
      <circle cx={x(dot.date)} cy={y(dot.value)} r="5" fill={ACCENT} stroke={edge} strokeWidth="2" />
    </svg>
  );
};

/** ホームに出す小さい線（目もりなし） */
export const TinyCurve: React.FC<{ list: Spot[]; w?: number; h?: number }> = ({ list, w = 126, h = 62 }) => {
  const pad = 6;
  const points = outline(list, 12);
  const [first, last] = [points[0], points[points.length - 1]];
  const values = points.map((p) => p.value);
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  const span = Math.max(1, time(last.date) - time(first.date));
  const x = (d: string): number => pad + ((time(d) - time(first.date)) / span) * (w - pad * 2);
  const y = (v: number): number => (hi === lo ? h / 2 : pad + (1 - (v - lo) / (hi - lo)) * (h - pad * 2 - 6));
  const path = pathOf(points, x, y);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ display: "block", width: "100%", maxWidth: w }}>
      <path d={`${path}L${x(last.date).toFixed(1)} ${h}L${pad} ${h}Z`} fill={BALANCE_COLOR} opacity="0.08" />
      <path d={path} fill="none" stroke={BALANCE_COLOR} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last.date)} cy={y(last.value)} r="4.5" fill={ACCENT} />
    </svg>
  );
};

export default BalanceCurve;
