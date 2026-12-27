// src/components/home/Spark.tsx — ホームの小さい折れ線（14日分）。押すと、その日に切りかわる
import React from "react";
import { lineRuns } from "../../domain/body";
import { ACCENT, IS_A, LINE_2, SECTION_COLORS, SOLID, TEXT_MUTED } from "../uiStyles";

const H = 38;

/** open＝まだ途中の日。線につながず、中の抜けた点にする */
const Spark: React.FC<{ values: Array<number | null>; open: boolean[]; picked: number; average: number | null; label: string; onPick: (i: number) => void }> = ({ values, open, picked, average, label, onPick }) => {
  const known = values.filter((v): v is number => v !== null);
  const lo = Math.min(...known);
  const hi = Math.max(...known);
  const pad = Math.max(1, (hi - lo) * 0.12);
  const x = (i: number): number => ((i + 0.5) / values.length) * 100;
  const y = (v: number): number => (1 - (v - lo + pad) / (hi - lo + pad * 2)) * H;
  const runs = lineRuns(values.map((v, i) => (open[i] ? null : v)));
  return (
    <div
      role="img"
      aria-label={label}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        onPick(Math.min(values.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * values.length))));
      }}
      style={{ position: "relative", height: H, minWidth: 0, cursor: "pointer", WebkitTapHighlightColor: "transparent" }}
    >
      {average !== null && <span style={{ position: "absolute", left: 0, right: 0, top: y(average), borderTop: `1px dashed ${LINE_2}` }} />}
      {picked >= 0 && <span style={{ position: "absolute", left: `${x(picked)}%`, top: -4, bottom: -4, width: 1, background: LINE_2 }} />}
      <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
        {runs.map((r) => (
          <polyline key={r[0]} points={r.map((i) => `${x(i)},${y(values[i] ?? 0)}`).join(" ")} fill="none" stroke={SECTION_COLORS.body} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      {values.map((v, i) => {
        if (v === null) return null;
        const on = i === picked;
        const size = on || open[i] ? 8 : IS_A ? 4 : 3;
        return <span key={i} style={{ position: "absolute", left: `${x(i)}%`, top: y(v), width: size, height: size, margin: `${-size / 2}px 0 0 ${-size / 2}px`, boxSizing: "border-box", borderRadius: 99, background: open[i] ? SOLID : on ? ACCENT : SECTION_COLORS.body, border: open[i] ? `2px solid ${on ? ACCENT : SECTION_COLORS.body}` : undefined }} />;
      })}
      {known.length === 0 && <span style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>–</span>}
    </div>
  );
};

export default Spark;
