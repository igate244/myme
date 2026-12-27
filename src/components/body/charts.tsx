// src/components/body/charts.tsx — からだの画面で使う小さな部品（睡眠の帯・切り替えのボタン列・目盛りの上端）
import React from "react";
import { formatMinutes } from "../../domain/body";
import type { BodyDay } from "../../domain/body";
import { LINE, LINE_2, lit, LIT_TEXT, SURFACE_2, TEXT_SUB, SECTION_COLORS } from "../uiStyles";
import { STAGE_META } from "./SleepTimeline";

export const ACCENT_BODY = SECTION_COLORS.body;
export const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
export const TWO_COLS = "minmax(0, 1fr) minmax(0, 1fr)";

export const stepsText = (d: BodyDay): string => (d.steps === null ? "—" : d.steps.toLocaleString("ja-JP"));
export const sleepText = (d: BodyDay): string => (d.sleepMin === null ? "—" : formatMinutes(d.sleepMin));

/** 縦軸の上端をきりのいい数にする（12,241 → 15,000） */
export const niceTop = (v: number): number => {
  if (v <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(v));
  const n = v / mag;
  const f = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => n <= x + 1e-9) ?? 10;
  return f * mag;
};

export const AXIS_W = "2.8rem";
/** 分析で「歩いた日」に分ける歩数 */
export const STEPS_TARGET = 6000;

/** 睡眠の内訳を、平らな帯で見せる */
export const StageBar: React.FC<{ day: BodyDay }> = ({ day }) => {
  const mins: Record<number, number | null> = { 0: day.awakeMin, 1: day.remMin, 2: day.lightMin, 3: day.deepMin };
  // 帯は「深い・浅い・レム・覚醒」の順（図の下から上）。色は一晩の流れの図と同じ
  const parts = [3, 2, 1, 0]
    .map((st) => ({ name: STAGE_META[st].name, min: mins[st], color: STAGE_META[st].color }))
    .filter((p) => p.min !== null && p.min > 0) as { name: string; min: number; color: string }[];
  if (parts.length === 0) return null;
  const total = parts.reduce((a, p) => a + p.min, 0);
  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: "flex", height: 8, borderRadius: 99, overflow: "hidden", gap: 2 }}>
        {parts.map((p) => (
          <div key={p.name} style={{ width: `${(p.min / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", marginTop: 8, fontSize: "0.74rem", color: TEXT_SUB }}>
        {parts.map((p) => (
          <span key={p.name}>
            <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: p.color, marginRight: 5 }} />
            {p.name} {formatMinutes(p.min)}
          </span>
        ))}
      </div>
    </div>
  );
};

/** 切り替えのボタン列。equal=true は横幅いっぱいを等分（1段目）、false は小さめの丸ボタン（2段目） */
export function TabBar<K extends string>({ tabs, value, onChange, equal }: { tabs: { key: K; label: string }[]; value: K; onChange: (k: K) => void; equal?: boolean }): React.ReactElement {
  return (
    <div data-side-scroll={equal ? undefined : true} style={equal ? { display: "grid", gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`, gap: 6, padding: 4, borderRadius: 99, background: SURFACE_2, border: `1px solid ${LINE}` } : { display: "flex", gap: 8, overflowX: "auto", padding: "2px 0 4px", scrollbarWidth: "none" }}>
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onChange(t.key)}
            aria-pressed={on}
            style={
              equal
                ? { all: "unset", boxSizing: "border-box", textAlign: "center", padding: "9px 0", borderRadius: 99, fontSize: "0.88rem", fontWeight: on ? 600 : 400, cursor: "pointer", fontFamily: "inherit", color: on ? LIT_TEXT : TEXT_SUB, background: "transparent", ...(on ? lit : {}) }
                : { all: "unset", boxSizing: "border-box", flexShrink: 0, padding: "8px 14px", borderRadius: 999, fontSize: "0.85rem", cursor: "pointer", fontFamily: "inherit", color: on ? LIT_TEXT : TEXT_SUB, background: SURFACE_2, border: `1px solid ${on ? "transparent" : LINE_2}`, ...(on ? lit : {}) }
            }
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export const NavButton: React.FC<{ label: string; disabled: boolean; onClick: () => void; aria?: string }> = ({ label, disabled, onClick, aria }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={aria ?? (label === "‹" ? "前の日" : "次の日")}
    style={{ all: "unset", boxSizing: "border-box", width: 44, height: 44, textAlign: "center", lineHeight: "44px", fontSize: "1.6rem", cursor: disabled ? "default" : "pointer", color: disabled ? LINE_2 : TEXT_SUB, fontFamily: "inherit" }}
  >
    {label}
  </button>
);
