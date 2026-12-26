// src/components/money/common.tsx — 家計の画面で使う部品（棒・明細の行）
import React from "react";
import { axisTicks, shortYen, yen, type Flow, type MoneyRow, type NamedSum } from "../../domain/money";
import { LINE, LINE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

/** 使った・出た／入った の色（暗い背景で見分けがつくのを確かめた2色） */
export const OUT_COLOR = "#c98f4e";
export const IN_COLOR = "#1f9e95";

const num: React.CSSProperties = { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

export const Yen: React.FC<{ value: number; size?: string }> = ({ value, size = "2.1rem" }) => (
  <span style={{ ...num, fontSize: size, fontWeight: 800, color: TEXT_MAIN, lineHeight: 1.25 }}>
    {yen(value)}
    <span style={{ fontSize: "0.85rem", fontWeight: 500, color: TEXT_SUB, marginLeft: 3 }}>円</span>
  </span>
);

const Dot: React.FC<{ color: string; label: string }> = ({ color, label }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}>
    <span style={{ width: 10, height: 10, borderRadius: 3, background: color, flexShrink: 0 }} />
    {label}
  </span>
);

const CHART_H = 120;
const AXIS_W = 38;

/** 12か月の棒（使った・入った）。押すとその月へ */
export const MonthBars: React.FC<{ months: Flow[]; outLabel: string; inLabel: string; onPick: (month: number) => void }> = ({ months, outLabel, inLabel, onPick }) => {
  const ticks = axisTicks(Math.max(...months.flatMap((m) => [m.out, m.in])));
  const max = ticks[ticks.length - 1];
  const bar = (v: number, color: string): React.ReactNode => (
    <span style={{ width: 8, height: (v / max) * CHART_H, minHeight: v > 0 ? 2 : 0, background: color, borderRadius: "3px 3px 0 0" }} />
  );
  return (
    <div>
      <div style={{ display: "flex", gap: 16, fontSize: "0.78rem", color: TEXT_SUB, marginBottom: 10 }}>
        <Dot color={OUT_COLOR} label={outLabel} />
        <Dot color={IN_COLOR} label={inLabel} />
      </div>
      <div style={{ position: "relative", paddingLeft: AXIS_W, paddingTop: 6 }}>
        {/* 縦の目もり（金額） */}
        {ticks.map((t) => (
          <div key={t} aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: 6 + CHART_H - (t / max) * CHART_H, borderTop: `1px solid ${t === 0 ? "transparent" : LINE}`, marginLeft: AXIS_W }}>
            <span style={{ ...num, position: "absolute", right: "100%", top: -9, marginRight: 6, fontSize: "0.7rem", lineHeight: "18px", color: TEXT_MUTED }}>{shortYen(t)}</span>
          </div>
        ))}
        <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))" }}>
        {months.map((m, i) => {
          const none = m.out === 0 && m.in === 0;
          return (
            <button
              key={i}
              type="button"
              disabled={none}
              onClick={() => onPick(i + 1)}
              aria-label={`${i + 1}月　${outLabel} ${yen(m.out)}円　${inLabel} ${yen(m.in)}円`}
              style={{ background: "transparent", border: "none", padding: 0, opacity: 1 }}
            >
              <span style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 2, height: CHART_H, borderBottom: `1px solid ${LINE_2}` }}>
                {bar(m.out, OUT_COLOR)}
                {bar(m.in, IN_COLOR)}
              </span>
              <span style={{ display: "block", textAlign: "center", fontSize: "0.75rem", lineHeight: "26px", color: none ? "#6a6357" : TEXT_SUB }}>{i + 1}</span>
            </button>
          );
        })}
        </div>
      </div>
    </div>
  );
};

/** 大項目ごとの横棒 */
export const CategoryBars: React.FC<{ rows: NamedSum[] }> = ({ rows }) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
      {rows.map((r) => (
        <div key={r.name} style={{ display: "grid", gridTemplateColumns: "6.6em minmax(0, 1fr) 5.4em", gap: 8, alignItems: "center", fontSize: "0.82rem" }}>
          <span style={{ color: TEXT_SUB, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span>
          <span style={{ height: 9, borderRadius: 4, background: "rgba(236,230,218,0.05)", overflow: "hidden" }}>
            <span style={{ display: "block", height: "100%", width: `${(r.value / max) * 100}%`, background: OUT_COLOR, borderRadius: 4 }} />
          </span>
          <span style={{ ...num, color: TEXT_MAIN, textAlign: "right" }}>{yen(r.value)}</span>
        </div>
      ))}
    </div>
  );
};

const md = (date: string): string => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

/** 明細の行。押すとその日の日記へ。plain は出入り（−も出す） */
export const MoneyRows: React.FC<{ rows: MoneyRow[]; onPick?: (date: string) => void; showDate?: boolean; signed?: boolean; note?: (r: MoneyRow) => string | undefined }> = ({ rows, onPick, showDate = true, signed, note }) => (
  <div>
    {rows.map((r, i) => {
      const under = note ? note(r) : r.cat;
      const inner = (
        <>
          {showDate && <span style={{ width: 38, flexShrink: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>{md(r.date)}</span>}
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere", fontSize: "0.86rem", lineHeight: 1.45, color: TEXT_MAIN }}>{r.name}</span>
            {under && <span style={{ display: "block", fontSize: "0.72rem", lineHeight: 1.4, color: TEXT_MUTED }}>{under}</span>}
          </span>
          <span style={{ ...num, flexShrink: 0, fontSize: "0.88rem", color: r.amount > 0 ? "#6cc3bb" : TEXT_MAIN }}>
            {r.amount > 0 ? "＋" : signed ? "−" : ""}
            {yen(Math.abs(r.amount))}
          </span>
        </>
      );
      const style: React.CSSProperties = { display: "flex", gap: 10, alignItems: "baseline", width: "100%", textAlign: "left", padding: "8px 0", background: "transparent", border: "none", borderTop: i === 0 ? "none" : `1px solid ${LINE}`, color: "inherit" };
      return onPick ? (
        <button key={r.id} type="button" onClick={() => onPick(r.date)} style={style}>
          {inner}
        </button>
      ) : (
        <div key={r.id} style={style}>
          {inner}
        </div>
      );
    })}
  </div>
);
