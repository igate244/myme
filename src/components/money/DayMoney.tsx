// src/components/money/DayMoney.tsx — 日記の画面に出す「この日のお金」（2026-12-26 本人の希望）
// その日の明細が無ければ何も出さない。見出しを押すと閉じられて、次からも閉じたまま（端末に控える）。
import React, { useMemo, useState } from "react";
import { flowOf, sortMoney, yearOf, yen, type MoneyRow } from "../../domain/money";
import { moneyQ, moneyStartYearQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { cardLabelStyle, LINE, TEXT_MAIN, TEXT_MUTED, ACCENT } from "../uiStyles";
import { MoneyRows } from "./common";

const CLOSED_KEY = "myme.dayMoneyClosed";
const SHOWN = 5;
const readClosed = (): boolean => {
  try {
    return localStorage.getItem(CLOSED_KEY) === "1";
  } catch {
    return false;
  }
};

const DayMoney: React.FC<{ date: string }> = ({ date }) => {
  const data = useLive(moneyQ).data;
  const start = useLive(moneyStartYearQ).data;
  const [closed, setClosed] = useState(readClosed);
  const [all, setAll] = useState(false);
  const day = useMemo(() => (data ?? []).filter((r) => r.date === date), [data, date]);
  if (start === undefined || day.length === 0) return null;
  // 家計簿をつけている年は計算対象だけ、つける前の年は口座の出入りを全部
  const book = yearOf({ date }) >= start;
  const rows = sortMoney(book ? day.filter((r) => !r.skip) : day);
  if (rows.length === 0) return null;
  const flow = flowOf(rows);
  const total = !book ? `${rows.length}件` : flow.out > 0 ? `${yen(flow.out)}円` : `＋${yen(flow.in)}円`;
  const toggle = (): void => {
    setClosed(!closed);
    try {
      localStorage.setItem(CLOSED_KEY, closed ? "0" : "1");
    } catch {
      /* 覚えられなくても開け閉めはできる */
    }
  };
  const shown: MoneyRow[] = all ? rows : rows.slice(0, SHOWN);
  return (
    <section style={{ border: `1px solid ${LINE}`, borderRadius: 14, padding: "0 12px", marginBottom: 18 }}>
      <button type="button" onClick={toggle} aria-expanded={!closed} style={{ display: "flex", alignItems: "baseline", gap: 8, width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "11px 0", color: TEXT_MAIN }}>
        <span style={{ ...cardLabelStyle, marginBottom: 0, flex: 1 }}>{book ? "この日のお金" : "この日の口座の出入り"}</span>
        <span style={{ fontSize: "0.9rem", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{total}</span>
        <span style={{ color: TEXT_MUTED, fontSize: "0.75rem" }}>{closed ? "開く" : "閉じる"}</span>
      </button>
      {!closed && (
        <div style={{ paddingBottom: 6 }}>
          <MoneyRows rows={shown} showDate={false} signed={!book} note={book ? undefined : (r) => r.bank} />
          {rows.length > shown.length && (
            <button type="button" onClick={() => setAll(true)} style={{ background: "transparent", border: "none", color: ACCENT, fontSize: "0.8rem", padding: "6px 0" }}>
              あと{rows.length - shown.length}件
            </button>
          )}
        </div>
      )}
    </section>
  );
};

export default DayMoney;
