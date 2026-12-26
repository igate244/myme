// src/components/money/ItemPage.tsx — 項目の中（6つのうちの4）：月ごとの動き → 店 → 明細
import React, { useMemo, useState } from "react";
import { monthlyFlow, sortMoney, yen, type MoneyRow } from "../../domain/money";
import { byShop, type Direction } from "../../domain/moneyInsight";
import { LINE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Card, cardBox, gapText, hintStyle, IN_COLOR, ItemBars, MoneyRows, OUT_COLOR, textButton, Yen } from "./common";

const SHOPS = 5;
const ROWS = 20;

const ItemPage: React.FC<{
  dir: Direction;
  /** その年の、この項目の明細 */
  rows: MoneyRow[];
  /** 去年の同じ時期の、この項目の合計（くらべられないときは null） */
  prev: number | null;
  /** 今年の途中か */
  partial: boolean;
  /** 途中の月（平均に入れない） */
  unfinished: number | null;
  month: number | null;
  onMonth: (month: number | null) => void;
  onRow: (r: MoneyRow) => void;
}> = ({ dir, rows, prev, partial, unfinished, month, onMonth, onRow }) => {
  const [allShops, setAllShops] = useState(false);
  const [allRows, setAllRows] = useState(false);
  const months = useMemo(() => monthlyFlow(rows).map((m) => m[dir]), [rows, dir]);
  const total = months.reduce((n, v) => n + v, 0);
  // 平均は、その項目が始まった月からでなく、その年の終わった月ぜんぶで割る
  const lastMonth = unfinished ?? 13;
  const full = months.slice(0, lastMonth - 1);
  const average = full.length > 0 ? full.reduce((n, v) => n + v, 0) / full.length : null;
  const shown = useMemo(() => sortMoney(month === null ? rows : rows.filter((r) => Number(r.date.slice(5, 7)) === month)), [rows, month]);
  const shops = useMemo(() => byShop(shown), [shown]);
  const when = month === null ? "この年" : `${month}月`;
  return (
    <>
      <div style={{ padding: "0 2px" }}>
        <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>{dir === "out" ? "1年の出費" : "1年の収入"}</div>
        <Yen value={total} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 16px", fontSize: "0.86rem", color: TEXT_SUB }}>
          {average !== null && average > 0 && <span>月に平均 {yen(average)}円</span>}
          {prev !== null && <span>{gapText(total, prev, partial)}</span>}
        </div>
      </div>
      <section style={cardBox}>
        <ItemBars months={months} average={average} color={dir === "out" ? OUT_COLOR : IN_COLOR} picked={month} onPick={(m) => onMonth(m === month ? null : m)} />
        <p style={{ ...hintStyle, marginTop: 4 }}>点線は平均。{month === null ? "月を押すと、下がその月だけになる" : "もう一度押すと、1年に戻る"}</p>
      </section>
      {shops.length > 1 && (
        <Card title={`${when}に多かった所`}>
          {(allShops ? shops : shops.slice(0, SHOPS)).map((s, i) => (
            <div key={s.name} style={{ display: "flex", gap: 10, alignItems: "baseline", padding: "8px 0", borderTop: i === 0 ? "none" : `1px solid ${LINE}` }}>
              <span style={{ flex: 1, minWidth: 0, fontSize: "0.86rem", color: TEXT_MAIN, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
              <span style={{ fontSize: "0.76rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>{s.count}回</span>
              <span style={{ fontSize: "0.88rem", color: TEXT_MAIN, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", minWidth: "5em", textAlign: "right" }}>{yen(s.value)}</span>
            </div>
          ))}
          {shops.length > SHOPS && (
            <button type="button" onClick={() => setAllShops(!allShops)} style={{ ...textButton, paddingBottom: 0 }}>
              {allShops ? "少なくする" : `あと${shops.length - SHOPS}か所`}
            </button>
          )}
        </Card>
      )}
      <Card title={`${when}の明細 ${shown.length}件`}>
        <MoneyRows rows={allRows ? shown : shown.slice(0, ROWS)} onPick={onRow} note={(r) => (dir === "out" ? r.sub : r.cat)} />
        {shown.length > ROWS && !allRows && (
          <button type="button" onClick={() => setAllRows(true)} style={{ ...textButton, paddingBottom: 0 }}>
            あと{shown.length - ROWS}件
          </button>
        )}
      </Card>
    </>
  );
};

export default ItemPage;
