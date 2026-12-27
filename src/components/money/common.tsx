// src/components/money/common.tsx — 家計の画面で使う部品（棒・明細の行）
import React from "react";
import { axisTicks, shortYen, yen, type Flow, type MoneyRow } from "../../domain/money";
import { PART_LABEL, outOf, type Compared, type Part, type Parts } from "../../domain/moneyInsight";
import { cardLabelStyle, cardStyle, LINE, LINE_2, NUM, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, ACCENT, LIT_TEXT } from "../uiStyles";

// 色の役目（2026-12-26 に整理）：残高は生成り、出費はだいだい1色の濃さで3つに分ける、収入は青緑だけ。となりどうしの見分けは確かめてある
export const BALANCE_COLOR = "#f0ede7";
export const OUT_COLOR = "#d29a58";
export const IN_COLOR = "#1f9e95";
export const PART_COLOR: Record<Part, string> = { fixed: "#8a6334", usual: OUT_COLOR, special: "#f3d9ae" };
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
  <span style={{ ...num, fontSize: size, ...NUM, color: TEXT_MAIN, lineHeight: 1.25 }}>
    {yen(value)}
    <span style={{ fontSize: "0.8rem", fontWeight: 400, letterSpacing: 0, color: TEXT_SUB, marginLeft: 4 }}>円</span>
  </span>
);

/** ＋12,345円 */
export const signedYen = (n: number): string => `${n > 0 ? "＋" : n < 0 ? "−" : "±"}${yen(Math.abs(n))}円`;

/** 出費と収入を1行に並べる（足し引きはしない。2026-12-26 本人の希望） */
export const InOut: React.FC<{ out: number; in: number; outLabel?: string; inLabel?: string; size?: string }> = ({ out, in: income, outLabel = "出費", inLabel = "収入", size = "1.35rem" }) => (
  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, padding: "0 2px" }}>
    {([[outLabel, out], [inLabel, income]] as const).map(([k, v]) => (
      <div key={k}>
        <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>{k}</div>
        <Yen value={v} size={size} />
      </div>
    ))}
  </div>
);

/** 去年との差：「去年の同じ時期より 1,200円多い」 */
export const gapText = (now: number, prev: number, partial: boolean): string => {
  const base = partial ? "去年の同じ時期" : "去年";
  return now === prev ? `${base}と同じ` : `${base}より ${yen(Math.abs(now - prev))}円${now > prev ? "多い" : "少ない"}`;
};

export const Dot: React.FC<{ color: string; label: string }> = ({ color, label }) => (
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
            <span style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 2, height: CHART_H, opacity: picked === undefined || picked === null || picked === i + 1 ? 1 : 0.35, borderBottom: `1px solid ${LINE_2}` }}>{draw(i, h)}</span>
            <span style={{ display: "block", textAlign: "center", fontSize: "0.75rem", lineHeight: "20px", margin: "4px 1px 0", borderRadius: 6, background: picked === i + 1 ? ACCENT : "transparent", color: !has(i) ? TEXT_MUTED : picked === i + 1 ? LIT_TEXT : TEXT_SUB, fontWeight: picked === i + 1 ? 800 : 400 }}>{i + 1}</span>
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
export const MonthBars: React.FC<{ months: Flow[]; outLabel: string; inLabel: string; picked: number | null; onPick: (month: number) => void }> = ({ months, outLabel, inLabel, picked, onPick }) => (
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
      picked={picked}
    />
  </div>
);

const STACK: Part[] = ["special", "usual", "fixed"];
/** 1か月分の棒：出費（決まって出る・ふだん・特別を積む）と収入 */
const pair = (m: Parts, h: (v: number) => number, width: number): React.ReactNode[] => {
  const parts = STACK.filter((p) => m[p] > 0);
  return [
    <span key="out" style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 1 }}>{parts.map((p, k) => bar(Math.max(1, h(m[p]) - (k === 0 ? 0 : 1)), PART_COLOR[p], k === 0, width))}</span>,
    bar(h(m.in), IN_COLOR, true, width - 3),
  ];
};
const topOf = (months: Parts[]): number => Math.max(1, ...months.flatMap((m) => [outOf(m), m.in]));
/** 出費と収入の12か月。押すとその月にしぼる */
export const PartBars: React.FC<{ months: Parts[]; picked: number | null; onPick: (month: number) => void }> = ({ months, picked, onPick }) => (
  <MonthChart
    max={topOf(months)}
    has={(i) => outOf(months[i]) > 0 || months[i].in > 0}
    label={(i) => `${i + 1}月　出費 ${yen(outOf(months[i]))}円　収入 ${yen(months[i].in)}円`}
    draw={(i, h) => pair(months[i], h, 10)}
    onPick={onPick}
    picked={picked}
  />
);
/** お金の最初の画面に出す、小さい見本 */
export const TinyBars: React.FC<{ months: Parts[] }> = ({ months }) => {
  const max = topOf(months);
  return (
    <span aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))", height: 38, marginTop: 8 }}>
      {months.map((m, i) => (
        <span key={i} style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 1, height: 38 }}>
          {pair(m, (v) => (v / max) * 38, 8)}
        </span>
      ))}
    </span>
  );
};
/** 出費の3つと収入の色の見出し。金額つきで1〜2行 */
export const PartLegend: React.FC<{ parts: Parts }> = ({ parts }) => (
  <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 14px", fontSize: "0.78rem", color: TEXT_SUB }}>
    {([["特別", parts.special, PART_COLOR.special], ["ふだん", parts.usual, PART_COLOR.usual], ["決まって出る", parts.fixed, PART_COLOR.fixed], ["収入", parts.in, IN_COLOR]] as const).map(([name, v, color]) => (
      <span key={name} style={{ display: "inline-flex", gap: 5, whiteSpace: "nowrap" }}>
        <Dot color={color} label={name} />
        <strong style={{ ...num, color: TEXT_MAIN }}>{yen(v)}</strong>
      </span>
    ))}
  </div>
);

/** 分け方ごとの金額 */
export const PartList: React.FC<{ parts: Parts }> = ({ parts }) => (
  <div style={{ marginTop: 8, fontSize: "0.84rem", color: TEXT_SUB }}>
    {STACK.map((p) => [PART_LABEL[p], parts[p], PART_COLOR[p]] as const).map(([name, v, color]) => (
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
    draw={(i, h) => <span style={{ width: 14, height: h(months[i]), minHeight: months[i] > 0 ? 2 : 0, background: color, borderRadius: "3px 3px 0 0" }} />}
    onPick={onPick}
    picked={picked}
    line={average}
  />
);

/** 項目ごとの金額と細い棒。prevLabel があれば前の年の棒と差も出す。押すとその項目の中へ */
export const ItemList: React.FC<{ rows: Compared[]; color: string; label?: string; prevLabel?: string; onPick?: (name: string) => void }> = ({ rows, color, label = "この年", prevLabel, onPick }) => {
  const max = Math.max(1, ...rows.flatMap((r) => (prevLabel ? [r.value, r.prev] : [r.value])));
  const line = (v: number, c: string, h: number): React.ReactNode => <span style={{ display: "block", width: `${(v / max) * 100}%`, minWidth: v > 0 ? 2 : 0, height: h, borderRadius: 3, background: c, marginTop: 3 }} />;
  return (
    <div>
      {rows.map((r) => (
        <button key={r.name} type="button" disabled={!onPick} onClick={() => onPick?.(r.name)} style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "9px 0", color: "inherit", opacity: 1 }}>
          <span style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: "0.88rem" }}>
            <span style={{ flex: 1, minWidth: 0, color: TEXT_MAIN, overflowWrap: "anywhere" }}>{r.name}</span>
            {prevLabel && (
              <span style={{ ...num, fontSize: "0.74rem", color: TEXT_MUTED }}>
                {r.value === r.prev ? "±0" : `${r.value > r.prev ? "＋" : "−"}${yen(Math.abs(r.value - r.prev))}`}
              </span>
            )}
            <strong style={{ ...num, color: TEXT_MAIN }}>{yen(r.value)}</strong>
            {onPick && <span aria-hidden style={{ color: TEXT_MUTED }}>›</span>}
          </span>
          {line(r.value, color, 4)}
          {prevLabel && line(r.prev, PREV_COLOR, 3)}
        </button>
      ))}
      {prevLabel && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 16px", fontSize: "0.75rem", color: TEXT_SUB, marginTop: 6 }}>
          <Dot color={color} label={label} />
          <Dot color={PREV_COLOR} label={`${prevLabel}（小さい数字はその差）`} />
        </div>
      )}
    </div>
  );
};

/** 並んだ中から1つ選ぶ切りかえ */
export const Segments = <T extends string | number | null>({ options, value, onChange, wide }: { options: ReadonlyArray<readonly [string, T]>; value: T; onChange: (v: T) => void; wide?: boolean }): React.ReactElement => (
  <div style={{ display: wide ? "flex" : "inline-flex", background: SURFACE_2, borderRadius: 11, padding: 3, flexShrink: 0 }}>
    {options.map(([name, v]) => (
      <button
        key={name}
        type="button"
        aria-pressed={v === value}
        onClick={() => v !== value && onChange(v)}
        style={{ flex: wide ? 1 : undefined, background: v === value ? "#4a4131" : "transparent", border: "none", borderRadius: 9, padding: wide ? "7px 4px" : "5px 13px", fontSize: "0.8rem", whiteSpace: "nowrap", color: v === value ? TEXT_MAIN : TEXT_SUB, fontWeight: v === value ? 700 : 400 }}
      >
        {name}
      </button>
    ))}
  </div>
);

/** 見出しの「‹ 2026年 ›」。前の年・次の年へ */
export const YearTitle: React.FC<{ year: number; years: number[]; onYear: (y: number) => void }> = ({ year, years, onYear }) => {
  const at = years.indexOf(year);
  const arrow = (to: number | undefined, mark: string, name: string): React.ReactNode => (
    <button type="button" aria-label={name} disabled={to === undefined} onClick={() => to !== undefined && onYear(to)} style={{ background: "transparent", border: "none", color: TEXT_SUB, fontSize: "1.3rem", lineHeight: 1, padding: "8px 12px", opacity: to === undefined ? 0.25 : 1 }}>
      {mark}
    </button>
  );
  // years は新しい順
  return (
    <>
      {arrow(years[at + 1], "‹", "前の年")}
      <span style={{ fontVariantNumeric: "tabular-nums" }}>{year}年</span>
      {arrow(at > 0 ? years[at - 1] : undefined, "›", "次の年")}
    </>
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
