// src/components/money/DayMoney.tsx — 日記の画面に出す「この日のお金」（2026-12-26 本人の希望）
// カードは使った日と記録の日がずれることがあるので「お金の記録」と書く（参考の値。2026-12-26 本人の指摘）。出費と収入は足し引きせず、1行に並べる（本人の希望）。
// その日の明細が無ければ何も出さない。ふだんは金額だけの1行で、押すとその場で明細が開く（本人の希望）。別の日へ移ると閉じる。
import React, { useMemo, useState } from "react";
import { flowOf, sortMoney, yearOf, yen, type MoneyRow } from "../../domain/money";
import { moneyQ, moneyStartYearQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { cardLabelStyle, LINE, TEXT_MAIN, TEXT_MUTED, ACCENT } from "../uiStyles";
import { MoneyRows } from "./common";

const SHOWN = 5;

const DayMoney: React.FC<{ date: string }> = ({ date }) => {
  const data = useLive(moneyQ).data;
  const start = useLive(moneyStartYearQ).data;
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const day = useMemo(() => (data ?? []).filter((r) => r.date === date), [data, date]);
  if (start === undefined || day.length === 0) return null;
  // 家計簿をつけている年は計算対象だけ、つける前の年は口座の出入りを全部
  const book = yearOf({ date }) >= start;
  const rows = sortMoney(book ? day.filter((r) => !r.skip) : day);
  if (rows.length === 0) return null;
  const flow = flowOf(rows);
  const parts: Array<[string, string]> = !book
    ? [["", `${rows.length}件`]]
    : [["出費", flow.out], ["収入", flow.in]].filter((p): p is [string, number] => Number(p[1]) > 0).map(([k, v]) => [k, `${yen(v)}円`]);
  const shown: MoneyRow[] = all ? rows : rows.slice(0, SHOWN);
  return (
    <section style={{ border: `1px solid ${LINE}`, borderRadius: 14, padding: "0 12px", marginBottom: 18 }}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} style={{ display: "flex", alignItems: "baseline", gap: 8, width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "11px 0", color: TEXT_MAIN }}>
        <span style={{ ...cardLabelStyle, marginBottom: 0, flex: 1, whiteSpace: "nowrap" }}>{book ? "お金の記録" : "口座の出入り"}</span>
        {parts.map(([k, v]) => (
          <span key={k} style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", fontSize: "0.88rem", fontWeight: 700 }}>
            {k && <span style={{ fontSize: "0.72rem", fontWeight: 500, color: TEXT_MUTED, marginRight: 4 }}>{k}</span>}
            {v}
          </span>
        ))}
        <span aria-hidden style={{ color: TEXT_MUTED, fontSize: "0.7rem", width: 12, textAlign: "right" }}>{open ? "▲" : "▼"}</span>
      </button>
      {open && (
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
