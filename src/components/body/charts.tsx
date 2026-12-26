// src/components/body/charts.tsx — からだの画面で使う小さな部品（棒グラフ・数字の面・切り替えのボタン列）
import React from "react";
import { formatMinutes } from "../../domain/body";
import type { BodyDay } from "../../domain/body";
import { cardStyle, LINE, LINE_2, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, SECTION_COLORS } from "../uiStyles";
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
/** 基準線：睡眠は7時間、歩数は6,000歩（グラフに色つきの線で出す） */
export const SLEEP_TARGET = 420;
export const STEPS_TARGET = 6000;

type Bar = { key: string; v: number | null; label?: string; on: boolean; aria: string; onClick: () => void };

/** 縦軸（目盛りの数字と薄い横線）つきの棒グラフ。floor〜top の間で棒の高さを決める */
export const BarChart: React.FC<{ bars: Bar[]; floor: number; top: number; ticks: number[]; tickText: (v: number) => string; target?: number; plotH?: number; gap?: number; children?: React.ReactNode }> = ({
  bars,
  floor,
  top,
  ticks,
  tickText,
  target,
  plotH = 100,
  gap = 3,
  children,
}) => {
  const frac = (v: number): number => Math.min(1, Math.max(0, (v - floor) / (top - floor || 1)));
  const boxH = plotH + 18; // 数字を棒の上に出すための余白
  return (
    <div style={{ display: "grid", gridTemplateColumns: `${AXIS_W} minmax(0, 1fr)`, gap: 6 }}>
      <div style={{ position: "relative", height: boxH }}>
        {ticks.map((t) => (
          <span key={t} style={{ position: "absolute", right: 0, bottom: frac(t) * plotH - 7, fontSize: "0.62rem", lineHeight: "14px", color: t === target ? ACCENT_BODY : TEXT_MUTED, whiteSpace: "nowrap" }}>
            {tickText(t)}
          </span>
        ))}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ position: "relative", height: boxH }}>
          {ticks.map((t) => (
            <div key={t} style={{ position: "absolute", left: 0, right: 0, bottom: frac(t) * plotH, height: 1, background: t === target ? ACCENT_BODY : LINE, opacity: t === target ? 0.7 : 1 }} />
          ))}
          <div style={{ position: "absolute", inset: 0, display: "grid", gridTemplateColumns: `repeat(${Math.max(1, bars.length)}, minmax(0, 1fr))`, gap, alignItems: "end" }}>
            {bars.map((b) => (
              <button
                key={b.key}
                type="button"
                onClick={b.onClick}
                aria-label={b.aria}
                style={{ all: "unset", boxSizing: "border-box", height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", cursor: "pointer", minWidth: 0 }}
              >
                {b.label && <span style={{ fontSize: "0.6rem", textAlign: "center", color: b.on ? TEXT_MAIN : TEXT_SUB, marginBottom: 3, whiteSpace: "nowrap" }}>{b.label}</span>}
                <span style={{ display: "block", height: b.v === null ? 2 : Math.max(2, Math.round(frac(b.v) * plotH)), background: b.v === null ? LINE : ACCENT_BODY, opacity: b.on || b.v === null ? 1 : 0.55, borderRadius: 1 }} />
              </button>
            ))}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
};

/** 面ひとつ（小さな見出し＋大きい数字＋補足） */
export const Tile: React.FC<{ label: string; value: string; unit?: string; sub?: string; children?: React.ReactNode; wide?: boolean; aside?: React.ReactNode; onOpen?: () => void }> = ({
  onOpen,
  aside,
  label,
  value,
  unit,
  sub,
  children,
  wide,
}) => (
  <div
    {...(onOpen ? { role: "button", tabIndex: 0, onClick: onOpen, onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && onOpen() } : {})}
    style={{ ...cardStyle, marginBottom: 0, padding: "14px 16px 16px", gridColumn: wide ? "1 / -1" : undefined, minWidth: 0, cursor: onOpen ? "pointer" : undefined }}
  >
    <div style={{ fontSize: "0.74rem", color: TEXT_MUTED, display: "flex", justifyContent: "space-between", gap: 8 }}>
      <span>{label}</span>
      {onOpen && <span aria-hidden="true">›</span>}
    </div>
    <div style={{ marginTop: 6, fontSize: "1.7rem", fontWeight: 600, lineHeight: 1.15, color: TEXT_MAIN, wordBreak: "break-word" }}>
      {value}
      {unit && value !== "—" && <span style={{ fontSize: "0.78rem", fontWeight: 400, color: TEXT_MUTED, marginLeft: 4 }}>{unit}</span>}
      {aside}
    </div>
    {sub && <div style={{ marginTop: 6, fontSize: "0.78rem", color: TEXT_SUB, lineHeight: 1.6, wordBreak: "break-word" }}>{sub}</div>}
    {children}
  </div>
);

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
      <div style={{ display: "flex", height: 10, borderRadius: 3, overflow: "hidden", gap: 2 }}>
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

/** グループの小見出し（睡眠・活動） */
export const GroupLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: "0.75rem", color: TEXT_MUTED, fontWeight: 600, margin: "8px 4px 0" }}>{children}</div>
);

/** 切り替えのボタン列。equal=true は横幅いっぱいを等分（1段目）、false は小さめの丸ボタン（2段目） */
export function TabBar<K extends string>({ tabs, value, onChange, equal }: { tabs: { key: K; label: string }[]; value: K; onChange: (k: K) => void; equal?: boolean }): React.ReactElement {
  return (
    <div data-side-scroll={equal ? undefined : true} style={equal ? { display: "grid", gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`, gap: 6, padding: 4, borderRadius: 10, background: SURFACE_2, border: `1px solid ${LINE}` } : { display: "flex", gap: 8, overflowX: "auto", padding: "2px 0 4px", scrollbarWidth: "none" }}>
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
                ? { all: "unset", boxSizing: "border-box", textAlign: "center", padding: "9px 0", borderRadius: 7, fontSize: "0.9rem", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", color: on ? "#14130f" : TEXT_SUB, background: on ? ACCENT_BODY : "transparent" }
                : { all: "unset", boxSizing: "border-box", flexShrink: 0, padding: "8px 14px", borderRadius: 999, fontSize: "0.85rem", cursor: "pointer", fontFamily: "inherit", color: on ? "#14130f" : TEXT_SUB, background: on ? ACCENT_BODY : SURFACE_2, border: `1px solid ${on ? ACCENT_BODY : LINE_2}` }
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
