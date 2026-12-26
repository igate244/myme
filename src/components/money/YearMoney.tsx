// src/components/money/YearMoney.tsx — 年表の年の見出しの下に出す「家計のまとめ」の1行（まとめの画面で「年表に出す」を押した年だけ）
import React, { useMemo } from "react";
import { flowOf, yearOf, yen } from "../../domain/money";
import { bookRows } from "../../domain/moneyInsight";
import { moneyOnTimelineQ, moneyQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { LINE_2, TEXT_MAIN, TEXT_MUTED } from "../uiStyles";
import { aimSummary } from "./place";

const Row: React.FC<{ year: number; onOpen: () => void }> = ({ year, onOpen }) => {
  const rows = useLive(moneyQ).data;
  const flow = useMemo(() => flowOf(bookRows(rows ?? [], year).filter((r) => yearOf(r) === year)), [rows, year]);
  if (flow.out === 0 && flow.in === 0) return null;
  return (
    <button
      type="button"
      onClick={() => {
        aimSummary(year);
        onOpen();
      }}
      style={{ display: "flex", flexWrap: "wrap", gap: "0 12px", alignItems: "baseline", width: "100%", textAlign: "left", background: "transparent", border: `1px dashed ${LINE_2}`, borderRadius: 12, padding: "7px 12px", margin: "0 0 8px", color: TEXT_MAIN, fontSize: "0.8rem", fontVariantNumeric: "tabular-nums" }}
    >
      <span style={{ color: TEXT_MUTED, flex: 1 }}>家計のまとめ</span>
      <span>出費 {yen(flow.out)}円</span>
      <span>収入 {yen(flow.in)}円</span>
    </button>
  );
};

const YearMoney: React.FC<{ year: number; onOpen: () => void }> = ({ year, onOpen }) => {
  const years = useLive(moneyOnTimelineQ).data;
  return years?.includes(year) ? <Row year={year} onOpen={onOpen} /> : null;
};

export default YearMoney;
