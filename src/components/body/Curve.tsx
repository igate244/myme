// src/components/body/Curve.tsx — なめらかな線と、その下のうすい光（ホームとからだの推移で同じ）
import React, { useId } from "react";
import { areaPath, smoothPath } from "../../domain/curve";

/** runs＝続いている記録ごとの点（x は0〜100、y は px）。記録の無い日はつながない */
export const Curve: React.FC<{ runs: Array<Array<readonly [number, number]>>; height: number; color: string; width?: number }> = ({ runs, height, color, width = 1.8 }) => {
  const id = useId();
  return (
    <svg aria-hidden viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2={height} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={color} stopOpacity={0.26} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {runs.map((r) => (
        <React.Fragment key={r[0]?.[0]}>
          <path d={areaPath(r, height)} fill={`url(#${id})`} />
          <path d={smoothPath(r)} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </React.Fragment>
      ))}
    </svg>
  );
};
