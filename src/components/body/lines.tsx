// src/components/body/lines.tsx — からだの「月」「年」の折れ線の部品（折れ線1つ・見出し・数字の面・横になぞって選ぶ枠）
import React, { useRef } from "react";
import { lineRuns } from "../../domain/body";
import { cardStyle, LINE, LINE_2, OK_COLOR, SOLID, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { ACCENT_BODY, AXIS_W, NavButton } from "./charts";

/** 左に目盛りの字、右に図 */
export const GRID = { display: "grid", gridTemplateColumns: `${AXIS_W} minmax(0, 1fr)`, gap: 6 } as const;

/** strong＝大きい緑の点（7時間以上）、open＝まだ途中の日（中の抜けた点）、label＝点の上の数字（点が少ない「週」だけ） */
export type Point = { v: number | null; strong?: boolean; open?: boolean; label?: string };

const Dot: React.FC<{ x: number; y: number; size: number; color: string; open?: boolean; ring?: boolean }> = ({ x, y, size, color, open, ring }) => (
  <span
    style={{
      position: "absolute",
      left: `${x}%`,
      top: y,
      width: size,
      height: size,
      margin: `${-size / 2}px 0 0 ${-size / 2}px`,
      boxSizing: "border-box",
      borderRadius: 99,
      background: open ? SOLID : color,
      border: open ? `2px solid ${color}` : undefined,
      boxShadow: ring ? `0 0 0 2px ${SOLID}, 0 0 0 3.5px ${TEXT_MAIN}` : undefined,
    }}
  />
);

/** 折れ線1つ。quiet＝点が多いとき用。点は、選んだ所と、前後に記録の無い所だけ。記録の無い日は線をつながない。途中の日（open）も、低く見えるのでつながない */
export const Line: React.FC<{ points: Point[]; floor: number; top: number; ticks: number[]; tickText: (v: number) => string; target?: number; plotH: number; picked: number; quiet?: boolean }> = ({ points, floor, top, ticks, tickText, target, plotH, picked, quiet }) => {
  const x = (i: number): number => ((i + 0.5) / points.length) * 100;
  const y = (v: number): number => (1 - Math.min(1, Math.max(0, (v - floor) / (top - floor)))) * plotH;
  const runs = lineRuns(points.map((p) => (p.open ? null : p.v))).filter((r) => r.length > 1);
  const inLine = new Set(runs.flat());
  return (
    <div style={{ ...GRID, padding: "10px 0 7px" }}>
      <div style={{ position: "relative", height: plotH }}>
        {ticks.map((t) => (
          <span key={t} style={{ position: "absolute", right: 0, top: y(t) - 7, fontSize: "0.62rem", lineHeight: "14px", color: t === target ? OK_COLOR : TEXT_MUTED, whiteSpace: "nowrap" }}>
            {tickText(t)}
          </span>
        ))}
      </div>
      <div style={{ position: "relative", height: plotH, minWidth: 0 }}>
        {ticks.map((t) => (
          <span key={t} style={{ position: "absolute", left: 0, right: 0, top: y(t), height: 1, background: t === target ? OK_COLOR : LINE, opacity: t === target ? 0.6 : 1 }} />
        ))}
        <span style={{ position: "absolute", left: `${x(picked)}%`, top: -8, bottom: -7, width: 1, background: LINE_2 }} />
        <svg viewBox={`0 0 100 ${plotH}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
          {runs.map((r) => (
            <polyline key={r[0]} points={r.map((i) => `${x(i)},${y(points[i].v ?? 0)}`).join(" ")} fill="none" stroke={ACCENT_BODY} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {points.map((p, i) =>
          p.v === null || (quiet && i !== picked && inLine.has(i)) ? null : <Dot key={i} x={x(i)} y={y(p.v)} size={p.strong ? 6 : p.open ? 8 : i === picked ? 7 : 3} color={p.strong ? OK_COLOR : ACCENT_BODY} open={p.open} ring={i === picked} />,
        )}
        {points.map((p, i) =>
          p.v === null || !p.label ? null : (
            <span key={`t${i}`} style={{ position: "absolute", left: `${x(i)}%`, top: y(p.v) - 21, transform: "translateX(-50%)", fontSize: "0.64rem", lineHeight: "14px", whiteSpace: "nowrap", color: i === picked ? TEXT_MAIN : TEXT_MUTED, textShadow: `0 0 3px ${SOLID}, 0 0 3px ${SOLID}` }}>
              {p.label}
            </span>
          ),
        )}
      </div>
    </div>
  );
};

export const Head: React.FC<{ title: string; children?: React.ReactNode }> = ({ title, children }) => (
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap", fontSize: "0.72rem", color: TEXT_MUTED }}>
    <span style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>{title}</span>
    <span>{children}</span>
  </div>
);

/** 図の代わりに出す1行 */
export const noneStyle: React.CSSProperties = { fontSize: "0.78rem", color: TEXT_MUTED, lineHeight: 1.7, padding: "8px 0 4px" };

/** 数字の面を3つ横に */
export const Chips: React.FC<{ items: { label: string; value: string; color?: string }[] }> = ({ items }) => (
  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 10 }}>
    {items.map((x) => (
      <div key={x.label} style={{ minWidth: 0, padding: "10px 2px", borderRadius: 14, background: SURFACE_2, border: `1px solid ${LINE}`, textAlign: "center" }}>
        <div style={{ fontSize: "0.64rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>{x.label}</div>
        <div style={{ marginTop: 3, fontSize: "1.2rem", fontWeight: 400, fontVariantNumeric: "tabular-nums", color: x.color ?? TEXT_MAIN }}>{x.value}</div>
      </div>
    ))}
  </div>
);

/** 枠と、‹ 題名 › の段 */
/** onMove が無ければ、題名だけ（月は、上の「今日の一日」のグラフの ‹ › で一緒に動く） */
export const LinesCard: React.FC<{ title: string; prev?: string; next?: string; atLatest?: boolean; onMove?: (n: 1 | -1) => void; children: React.ReactNode }> = ({ title, prev, next, atLatest = false, onMove, children }) => (
  <div style={{ ...cardStyle, marginBottom: 0, padding: onMove ? "12px 14px 18px" : "16px 14px 18px" }}>
    {onMove ? (
      <div style={{ display: "grid", gridTemplateColumns: "44px minmax(0, 1fr) 44px", alignItems: "center" }}>
        <NavButton label="‹" disabled={false} onClick={() => onMove(-1)} aria={prev} />
        <div style={{ textAlign: "center", fontSize: "1.1rem", fontWeight: 400, letterSpacing: "0.02em", fontVariantNumeric: "tabular-nums", color: TEXT_MAIN }}>{title}</div>
        <NavButton label="›" disabled={atLatest} onClick={() => onMove(1)} aria={next} />
      </div>
    ) : (
      <div style={{ padding: "0 4px", fontSize: "0.8rem", fontWeight: 600, color: TEXT_SUB }}>{title}</div>
    )}
    {children}
  </div>
);

/** 押す・横になぞる・左右のキーで、横に count 個ならんだうちの1つを選ぶ枠。1つの幅が指より細いので、押した所にいちばん近いものを選ぶ */
export const Scrub: React.FC<{ count: number; at: number; label: string; text: string; onPick: (i: number) => void; columns?: React.CSSProperties; children: React.ReactNode }> = ({ count, at, label, text, onPick, columns = GRID, children }) => {
  const plot = useRef<HTMLDivElement>(null);
  const choose = (i: number): void => onPick(Math.min(count - 1, Math.max(0, i)));
  const point = (e: React.PointerEvent): void => {
    const box = plot.current?.getBoundingClientRect();
    if (box && box.width > 0) choose(Math.floor(((e.clientX - box.left) / box.width) * count));
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={1}
      aria-valuemax={count}
      aria-valuenow={at + 1}
      aria-valuetext={text}
      onPointerDown={point}
      onPointerMove={(e) => (e.pointerType !== "mouse" || e.buttons > 0) && point(e)}
      onKeyDown={(e) => {
        const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
        if (step === 0) return;
        e.preventDefault();
        choose(at + step);
      }}
      style={{ marginTop: 16, touchAction: "pan-y", cursor: "pointer", userSelect: "none", WebkitUserSelect: "none", WebkitTapHighlightColor: "transparent" }}
    >
      <div style={columns}>
        <span />
        <div ref={plot} />
      </div>
      {children}
    </div>
  );
};

/** 選んだ所の数字。押すと、そこを開く */
export const Readout: React.FC<{ title: string; open: string; aria: string; disabled?: boolean; onOpen: () => void; parts: { label: string; value: string; sub?: string; color?: string }[] }> = ({ title, open, aria, disabled, onOpen, parts }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onOpen}
    aria-label={aria}
    style={{ display: "block", width: "100%", marginTop: 12, padding: "12px 14px", textAlign: "left", borderRadius: 16, background: SURFACE_2, border: `1px solid ${LINE_2}`, color: TEXT_MAIN, fontFamily: "inherit" }}
  >
    <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.86rem", fontWeight: 600 }}>
      <span>{title}</span>
      {!disabled && <span style={{ fontSize: "0.72rem", fontWeight: 400, color: TEXT_SUB, whiteSpace: "nowrap" }}>{open} ›</span>}
    </span>
    <span style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(4, parts.length)}, minmax(0, 1fr))`, gap: 8, marginTop: 7 }}>
      {parts.map((p) => (
        <span key={p.label} style={{ minWidth: 0 }}>
          <span style={{ display: "block", fontSize: "0.66rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>{p.label}</span>
          <span style={{ display: "block", fontSize: p.color ? "1.2rem" : "0.98rem", fontWeight: p.color ? 700 : undefined, color: p.color && p.value !== "—" ? p.color : undefined, marginTop: 1 }}>{p.value}</span>
          {p.sub && <span style={{ display: "block", fontSize: "0.62rem", color: TEXT_MUTED, marginTop: 1 }}>{p.sub}</span>}
        </span>
      ))}
    </span>
  </button>
);
