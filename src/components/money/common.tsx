// src/components/money/common.tsx — 家計の画面で使う部品（棒・明細の行）
import React from "react";
import { axisTicks, shortYen, yen, type Flow, type MoneyRow } from "../../domain/money";
import { PART_LABEL, outOf, type Compared, type Part, type Parts } from "../../domain/moneyInsight";
import { cardLabelStyle, cardStyle, LINE, LINE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, ACCENT } from "../uiStyles";

/** 使った・出た／入った の色（暗い背景で見分けがつくのを確かめた2色） */
export const OUT_COLOR = "#c98f4e";
export const IN_COLOR = "#1f9e95";
/** 出費の3つの分け方の色（となりどうしと、収入の色とも見分けがつくのを確かめた） */
export const PART_COLOR: Record<Part, string> = { fixed: "#7d6fd0", usual: OUT_COLOR, special: "#b8506f" };
const PREV_COLOR = "#6b6355";

export const cardBox: React.CSSProperties = { ...cardStyle, marginBottom: 0 };
export const hintStyle: React.CSSProperties = { margin: "8px 0 0", fontSize: "0.75rem", color: TEXT_MUTED };
export const textButton: React.CSSProperties = { background: "transparent", border: "none", color: ACCENT, fontSize: "0.82rem", padding: "6px 0" };
export const noteStyle: React.CSSProperties = { margin: 0, border: `1px dashed ${LINE_2}`, borderRadius: 12, padding: "10px 12px", color: TEXT_SUB, fontSize: "0.84rem" };

export const Card: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section style={cardBox}>
    <h3 style={{ ...cardLabelStyle, fontSize: "0.8rem", margin: "0 0 8px" }}>{title}</h3>
    {children}
  </section>
);

const num: React.CSSProperties = { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

export const Yen: React.FC<{ value: number; size?: string }> = ({ value, size = "2.1rem" }) => (
  <span style={{ ...num, fontSize: size, fontWeight: 800, color: TEXT_MAIN, lineHeight: 1.25 }}>
    {yen(value)}
    <span style={{ fontSize: "0.85rem", fontWeight: 500, color: TEXT_SUB, marginLeft: 3 }}>円</span>
  </span>
);

/** 出費と収入を1行に並べる（足し引きはしない。2026-12-26 本人の希望） */
export const InOut: React.FC<{ out: number; in: number; outLabel?: string; inLabel?: string }> = ({ out, in: income, outLabel = "出費", inLabel = "収入" }) => (
  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, padding: "0 2px" }}>
    {([[outLabel, out], [inLabel, income]] as const).map(([k, v]) => (
      <div key={k}>
        <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>{k}</div>
        <Yen value={v} size="1.35rem" />
      </div>
    ))}
  </div>
);

/** 去年との差：「去年の同じ時期より 1,200円多い」 */
export const gapText = (now: number, prev: number, partial: boolean): string => {
  const base = partial ? "去年の同じ時期" : "去年";
  return now === prev ? `${base}と同じ` : `${base}より ${yen(Math.abs(now - prev))}円${now > prev ? "多い" : "少ない"}`;
};

const Dot: React.FC<{ color: string; label: string }> = ({ color, label }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}>
    <span style={{ width: 10, height: 10, borderRadius: 3, background: color, flexShrink: 0 }} />
    {label}
  </span>
);

const CHART_H = 120;
const AXIS_W = 38;

/** 縦の目もり（金額）と12か月の枠。中の棒は draw が描く */
const MonthChart: React.FC<{
  max: number;
  /** 棒のない月は押せない */
  has: (i: number) => boolean;
  label: (i: number) => string;
  draw: (i: number, h: (v: number) => number) => React.ReactNode;
  onPick: (month: number) => void;
  picked?: number | null;
  /** 横の点線（平均） */
  line?: number | null;
}> = ({ max: top, has, label, draw, onPick, picked, line }) => {
  const ticks = axisTicks(top);
  const max = ticks[ticks.length - 1];
  const h = (v: number): number => (v / max) * CHART_H;
  return (
    <div style={{ position: "relative", paddingLeft: AXIS_W, paddingTop: 6 }}>
      {ticks.map((t) => (
        <div key={t} aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: 6 + CHART_H - h(t), borderTop: `1px solid ${t === 0 ? "transparent" : LINE}`, marginLeft: AXIS_W }}>
          <span style={{ ...num, position: "absolute", right: "100%", top: -9, marginRight: 6, fontSize: "0.7rem", lineHeight: "18px", color: TEXT_MUTED }}>{shortYen(t)}</span>
        </div>
      ))}
      <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))" }}>
        {Array.from({ length: 12 }, (_, i) => (
          <button key={i} type="button" disabled={!has(i)} onClick={() => onPick(i + 1)} aria-label={label(i)} aria-pressed={picked === undefined ? undefined : picked === i + 1} style={{ background: "transparent", border: "none", padding: 0, opacity: 1 }}>
            <span style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 2, height: CHART_H, borderBottom: `1px solid ${LINE_2}` }}>{draw(i, h)}</span>
            <span style={{ display: "block", textAlign: "center", fontSize: "0.75rem", lineHeight: "26px", color: !has(i) ? "#6a6357" : picked === i + 1 ? ACCENT : TEXT_SUB, fontWeight: picked === i + 1 ? 800 : 400 }}>{i + 1}</span>
          </button>
        ))}
      </div>
      {line ? <div aria-hidden="true" style={{ position: "absolute", left: AXIS_W, right: 0, top: 6 + CHART_H - h(line), borderTop: `2px dashed ${TEXT_SUB}`, pointerEvents: "none" }} /> : null}
    </div>
  );
};
const bar = (height: number, color: string, round = true, width = 8): React.ReactNode => (
  <span key={color} style={{ width, height, minHeight: height > 0 ? 2 : 0, background: color, borderRadius: round ? "3px 3px 0 0" : 0, flexShrink: 0 }} />
);

/** 出た・入った（家計簿をつける前の年）。押すとその月へ */
export const MonthBars: React.FC<{ months: Flow[]; outLabel: string; inLabel: string; onPick: (month: number) => void }> = ({ months, outLabel, inLabel, onPick }) => (
  <div>
    <div style={{ display: "flex", gap: 16, fontSize: "0.78rem", color: TEXT_SUB, marginBottom: 10 }}>
      <Dot color={OUT_COLOR} label={outLabel} />
      <Dot color={IN_COLOR} label={inLabel} />
    </div>
    <MonthChart
      max={Math.max(...months.flatMap((m) => [m.out, m.in]))}
      has={(i) => months[i].out > 0 || months[i].in > 0}
      label={(i) => `${i + 1}月　${outLabel} ${yen(months[i].out)}円　${inLabel} ${yen(months[i].in)}円`}
      draw={(i, h) => [bar(h(months[i].out), OUT_COLOR), bar(h(months[i].in), IN_COLOR)]}
      onPick={onPick}
    />
  </div>
);

const STACK: Part[] = ["special", "usual", "fixed"];
/** 出費（決まって出る・ふだん・特別を積む）と収入を並べた棒。押すとその月へ */
export const PartBars: React.FC<{ months: Parts[]; total: Parts; onPick: (month: number) => void }> = ({ months, total, onPick }) => (
  <div>
    <MonthChart
      max={Math.max(...months.flatMap((m) => [outOf(m), m.in]))}
      has={(i) => outOf(months[i]) > 0 || months[i].in > 0}
      label={(i) => `${i + 1}月　出費 ${yen(outOf(months[i]))}円　収入 ${yen(months[i].in)}円`}
      draw={(i, h) => {
        const parts = STACK.filter((p) => months[i][p] > 0);
        return [
          <span key="out" style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 1 }}>{parts.map((p, k) => bar(Math.max(1, h(months[i][p]) - (k === 0 ? 0 : 1)), PART_COLOR[p], k === 0, 9))}</span>,
          bar(h(months[i].in), IN_COLOR, true, 7),
        ];
      }}
      onPick={onPick}
    />
    <PartList parts={total} income />
  </div>
);

/** 分け方ごとの金額（色の見出しも兼ねる） */
export const PartList: React.FC<{ parts: Parts; income?: boolean }> = ({ parts, income }) => (
  <div style={{ marginTop: 8, fontSize: "0.84rem", color: TEXT_SUB }}>
    {([...STACK.map((p) => [PART_LABEL[p], parts[p], PART_COLOR[p]] as const), ...(income ? [["収入", parts.in, IN_COLOR] as const] : [])]).map(([name, v, color]) => (
      <div key={name} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "3px 0" }}>
        <Dot color={color} label={name} />
        <span style={{ ...num, color: TEXT_MAIN }}>{yen(v)}円</span>
      </div>
    ))}
  </div>
);

/** 1つの項目の12か月。点線は平均。押すとその月にしぼる */
export const ItemBars: React.FC<{ months: number[]; average: number | null; color: string; picked: number | null; onPick: (month: number) => void }> = ({ months, average, color, picked, onPick }) => (
  <MonthChart
    max={Math.max(...months)}
    has={(i) => months[i] > 0}
    label={(i) => `${i + 1}月 ${yen(months[i])}円`}
    draw={(i, h) => <span style={{ width: 14, height: h(months[i]), minHeight: months[i] > 0 ? 2 : 0, background: color, borderRadius: "3px 3px 0 0", opacity: picked === null || picked === i + 1 ? 1 : 0.45 }} />}
    onPick={onPick}
    picked={picked}
    line={average}
  />
);

/** 項目ごとの横棒。prevLabel があれば前の年の棒と差も出す。押すとその項目の中へ */
export const ItemList: React.FC<{ rows: Compared[]; color: string; label?: string; prevLabel?: string; onPick?: (name: string) => void }> = ({ rows, color, label = "この年", prevLabel, onPick }) => {
  const max = Math.max(1, ...rows.flatMap((r) => (prevLabel ? [r.value, r.prev] : [r.value])));
  const line = (v: number, c: string, dim: boolean): React.ReactNode => (
    <span style={{ display: "flex", alignItems: "center", gap: 7, height: 16 }}>
      <span style={{ width: `${(v / max) * 68}%`, minWidth: v > 0 ? 2 : 0, height: 8, borderRadius: "0 4px 4px 0", background: c, flexShrink: 0 }} />
      <span style={{ ...num, fontSize: "0.76rem", color: dim ? TEXT_MUTED : TEXT_SUB }}>{yen(v)}</span>
    </span>
  );
  return (
    <div>
      {rows.map((r, i) => (
        <button key={r.name} type="button" disabled={!onPick} onClick={() => onPick?.(r.name)} style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", borderTop: i === 0 ? "none" : `1px solid ${LINE}`, padding: "8px 0", color: "inherit", opacity: 1 }}>
          <span style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: "0.86rem" }}>
            <span style={{ flex: 1, minWidth: 0, color: TEXT_MAIN, overflowWrap: "anywhere" }}>{r.name}</span>
            {prevLabel && (
              <span style={{ ...num, fontSize: "0.8rem", color: TEXT_SUB }}>
                {r.value === r.prev ? "±0" : `${r.value > r.prev ? "＋" : "−"}${yen(Math.abs(r.value - r.prev))}`}円
              </span>
            )}
            {onPick && <span aria-hidden style={{ color: TEXT_MUTED }}>›</span>}
          </span>
          {line(r.value, color, false)}
          {prevLabel && line(r.prev, PREV_COLOR, true)}
        </button>
      ))}
      {prevLabel && (
        <div style={{ display: "flex", gap: 16, fontSize: "0.75rem", color: TEXT_SUB, marginTop: 6 }}>
          <Dot color={color} label={label} />
          <Dot color={PREV_COLOR} label={prevLabel} />
        </div>
      )}
    </div>
  );
};

export const md = (date: string): string => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

/** 明細の行。signed は出入り（−も出す） */
export const MoneyRows: React.FC<{ rows: MoneyRow[]; onPick?: (r: MoneyRow) => void; showDate?: boolean; signed?: boolean; note?: (r: MoneyRow) => string | undefined }> = ({ rows, onPick, showDate = true, signed, note }) => (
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
        <button key={r.id} type="button" onClick={() => onPick(r)} style={style}>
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
