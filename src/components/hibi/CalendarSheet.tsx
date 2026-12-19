// src/components/hibi/CalendarSheet.tsx — 月のカレンダー（日記のある日に点）。押すとその日へ
import React, { useMemo, useState } from "react";
import { modalOverlayStyle, modalContentStyle, secondaryButtonStyle, TEXT_MAIN, TEXT_MUTED, ACCENT, DANGER_COLOR } from "../uiStyles";

const pad = (n: number): string => String(n).padStart(2, "0");

const CalendarSheet: React.FC<{ date: string; today: string; written: Set<string>; onPick: (date: string) => void; onClose: () => void }> = ({ date, today, written, onPick, onClose }) => {
  const [ym, setYm] = useState(date.slice(0, 7));
  const [y, m] = ym.split("-").map(Number);
  const cells = useMemo(() => {
    const first = new Date(y, m - 1, 1).getDay();
    const days = new Date(y, m, 0).getDate();
    return [...Array.from({ length: first }, () => null), ...Array.from({ length: days }, (_, i) => `${ym}-${pad(i + 1)}`)];
  }, [y, m, ym]);
  const count = cells.filter((c) => c && written.has(c)).length;
  const move = (d: number): void => {
    const nd = new Date(y, m - 1 + d, 1);
    setYm(`${nd.getFullYear()}-${pad(nd.getMonth() + 1)}`);
  };
  const nav: React.CSSProperties = { ...secondaryButtonStyle, border: "none", fontSize: "1.2rem", padding: "6px 14px" };
  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 10 }}>
          <button type="button" onClick={() => move(-1)} style={nav} aria-label="前の月">‹</button>
          <span style={{ flex: 1, textAlign: "center", fontWeight: 800, color: TEXT_MAIN }}>
            {y}年{m}月<span style={{ fontSize: "0.75rem", color: TEXT_MUTED, fontWeight: 500 }}>　{count}日書いた</span>
          </span>
          <button type="button" onClick={() => move(1)} style={nav} aria-label="次の月">›</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 4, textAlign: "center" }}>
          {"日月火水木金土".split("").map((w, i) => (
            <span key={w} style={{ fontSize: "0.72rem", color: i === 0 ? DANGER_COLOR : TEXT_MUTED, paddingBottom: 4 }}>{w}</span>
          ))}
          {cells.map((c, i) =>
            c ? (
              <button
                key={c}
                type="button"
                onClick={() => onPick(c)}
                style={{
                  aspectRatio: "1",
                  borderRadius: 999,
                  border: c === date ? `1.5px solid ${ACCENT}` : "1.5px solid transparent",
                  background: c === today ? `${ACCENT}22` : "transparent",
                  color: TEXT_MAIN,
                  fontSize: "0.9rem",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                  padding: 0,
                }}
              >
                {Number(c.slice(8))}
                <span style={{ width: 5, height: 5, borderRadius: 999, background: written.has(c) ? ACCENT : "transparent" }} />
              </button>
            ) : (
              <span key={`e${i}`} />
            ),
          )}
        </div>
        <button type="button" onClick={() => onPick(today)} style={{ ...secondaryButtonStyle, width: "100%", marginTop: 14 }}>
          今日へ
        </button>
      </div>
    </div>
  );
};

export default CalendarSheet;
