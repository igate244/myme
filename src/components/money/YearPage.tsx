// src/components/money/YearPage.tsx — 1年の出入り。月を押しても画面は移らず、上の金額と下の中身がその月に入れかわる（2026-12-26）
//
//   * 家計簿として見る年：出費と収入（足し引きはしない。本人の希望）・12か月・何に使った／明細／大きい出費
//   * つける前の年：口座ごとの出入りだけ（カードやほかの口座が抜けていて、出費として出すと少なく見えるため）。年どうしは比べない
import React, { useMemo, useState } from "react";
import { bigMoves, bigSpends, flowOf, sortMoney, yen, type MoneyRow } from "../../domain/money";
import { byGap, compareItems, outOf, partsOf, uncategorized, type Direction, type MoneyEvent, type PartOf } from "../../domain/moneyInsight";
import { chipStyle, LINE, secondaryButtonStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { gapText, hintStyle, IN_COLOR, InOut, ItemList, md, MonthBars, MoneyRows, noteStyle, OUT_COLOR, PartBars, PartLegend, Segments, textButton } from "./common";
import type { YearTab } from "./place";
import type { YearData } from "./yearData";

const NO_ROWS: MoneyRow[] = [];
const TOP_ITEMS = 8;
const ROWS = 40;
const BIG = 10;
/** 未分類がこれより多い年とくらべるときは、ひとこと添える */
const MANY_UNCATEGORIZED = 20;

const heading: React.CSSProperties = { margin: "0 0 2px", fontSize: "0.92rem", fontWeight: 700, color: TEXT_MAIN };

/** 何に使った・入ったお金の中身。去年があれば並べてくらべる */
const Items: React.FC<{ dir: Direction; rows: MoneyRow[]; prev: MoneyRow[] | null; label?: string; prevLabel?: string; onPick: (item: string) => void }> = ({ dir, rows, prev, label, prevLabel, onPick }) => {
  const [all, setAll] = useState(false);
  const [gap, setGap] = useState(false);
  const list = useMemo(() => {
    const items = compareItems(rows, prev ?? NO_ROWS, dir);
    return gap && prev ? byGap(items) : items;
  }, [rows, prev, dir, gap]);
  if (list.length === 0) return <p style={{ ...hintStyle, textAlign: "center", padding: "14px 0" }}>{dir === "out" ? "出費は無い" : "収入は無い"}</p>;
  const rest = list.slice(TOP_ITEMS);
  const fold = rest.length > 1;
  const loose = dir === "out" && prev ? uncategorized(prev) : 0;
  return (
    <div>
      {prev && dir === "out" && (
        <div style={{ display: "flex", gap: 6, marginBottom: 4 }}>
          {([["多い順", false], ["去年との差が大きい順", true]] as const).map(([name, v]) => (
            <button key={name} type="button" aria-pressed={gap === v} onClick={() => setGap(v)} style={chipStyle(gap === v)}>
              {name}
            </button>
          ))}
        </div>
      )}
      <ItemList rows={fold && !all ? list.slice(0, TOP_ITEMS) : list} color={dir === "out" ? OUT_COLOR : IN_COLOR} label={label} prevLabel={prev ? prevLabel : undefined} onPick={onPick} />
      {fold && (
        <button type="button" onClick={() => setAll(!all)} style={{ ...textButton, paddingBottom: 0 }}>
          {all ? "少なくする" : `あと${rest.length}項目（合わせて ${yen(rest.reduce((n, r) => n + r.value, 0))}円）`}
        </button>
      )}
      {loose >= MANY_UNCATEGORIZED && <p style={hintStyle}>去年は未分類が{loose}件あるから、そのぶん差がずれている。</p>}
    </div>
  );
};

const Rows: React.FC<{ rows: MoneyRow[]; book: boolean; onRow: (r: MoneyRow) => void }> = ({ rows, book, onRow }) => {
  const [count, setCount] = useState(ROWS);
  return (
    <div>
      <MoneyRows rows={rows.slice(0, count)} onPick={onRow} signed={!book} note={book ? undefined : () => undefined} />
      {rows.length > count && (
        <button type="button" onClick={() => setCount(count + 200)} style={{ ...textButton, paddingBottom: 0 }}>
          あと{rows.length - count}件
        </button>
      )}
    </div>
  );
};

const YearPage: React.FC<{
  data: YearData;
  part: PartOf;
  month: number | null;
  tab: YearTab;
  onChange: (month: number | null, tab: YearTab) => void;
  onBank: (bank: string) => void;
  onItem: (item: string, dir: Direction) => void;
  onRow: (r: MoneyRow) => void;
  /** この年にかかる「できごと」と、使った金額 */
  events: Array<{ event: MoneyEvent; out: number }>;
  onEvent: (id: string | null) => void;
}> = ({ data, part, month: asked, tab: askedTab, onChange, onBank, onItem, onRow, events, onEvent }) => {
  const { year, book, rows, months, parts, prev, now, latest } = data;
  const month = asked !== null && (months[asked - 1].out > 0 || months[asked - 1].in > 0) ? asked : null;
  const tab = book || askedTab !== "items" ? askedTab : "rows";
  const shown = useMemo(() => (month === null ? rows : rows.filter((r) => Number(r.date.slice(5, 7)) === month)), [rows, month]);
  const list = useMemo(() => sortMoney(shown), [shown]);
  const flow = flowOf(shown);
  // 毎月あるものかどうかは1年で見るので、1年分から選んでから月にしぼる
  const big = useMemo(() => {
    const all = book ? bigSpends(rows.filter((r) => part(r) !== "fixed"), Infinity) : bigMoves(rows, Infinity);
    return all.filter((r) => month === null || Number(r.date.slice(5, 7)) === month).slice(0, BIG);
  }, [rows, book, part, month]);
  const pick = (m: number): void => onChange(m === month ? null : m, tab);
  const prevLabel = `${year - 1}年${now ? "の同じ時期" : ""}`;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 32, padding: "0 2px" }}>
        <span style={{ fontSize: "1.2rem", fontWeight: 800, color: TEXT_MAIN }}>
          {month === null ? "1年" : `${month}月`}
          {now && latest && (month === null || month === data.unfinished) && <span style={{ fontSize: "0.78rem", fontWeight: 400, color: TEXT_MUTED, marginLeft: 8 }}>{md(latest)}まで</span>}
        </span>
        {month !== null && (
          <button type="button" onClick={() => onChange(null, tab)} style={{ ...secondaryButtonStyle, padding: "4px 12px", fontSize: "0.8rem" }}>
            1年に戻す
          </button>
        )}
      </div>

      {!book && (
        <>
          <p style={noteStyle}>家計簿をつける前の年。カードなどが抜けているかもしれないから、口座の出入りだけ。</p>
          {data.accounts.length > 1 && (
            <div style={{ display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none" }}>
              {data.accounts.map((a) => (
                <button key={a.bank} type="button" onClick={() => onBank(a.bank)} aria-pressed={a === data.account} style={{ ...chipStyle(a === data.account), flexShrink: 0 }}>
                  {a.bank}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div>
        <InOut out={flow.out} in={flow.in} outLabel={book ? "出費" : "口座から出た"} inLabel={book ? "収入" : "口座に入った"} size="1.6rem" />
        {/* 月を押しても下がずれないように、1行分の高さは取っておく */}
        {book && (
          <div style={{ padding: "2px 2px 0", fontSize: "0.82rem", color: TEXT_SUB, minHeight: "1.6em" }}>
            {month === null && prev && `出費は${gapText(flow.out, outOf(partsOf(prev, part)), now)}`}
          </div>
        )}
      </div>

      <div>
        {book ? <PartBars months={parts} picked={month} onPick={pick} /> : <MonthBars months={months} outLabel="出た" inLabel="入った" picked={month} onPick={pick} />}
        {month === null && <p style={{ ...hintStyle, marginTop: 4, textAlign: "center" }}>月を押すと、その月だけになる</p>}
      </div>
      {book && (
        <div>
          <PartLegend parts={partsOf(shown, part)} />
          {month === null && data.usual !== null && <p style={{ ...hintStyle, margin: "4px 0 0" }}>ふだんのお金は、月に{yen(Math.round(data.usual / 1000) * 1000)}円くらい</p>}
        </div>
      )}

      <Segments
        wide
        options={book ? ([["何に使った", "items"], ["明細", "rows"], ["大きい出費", "big"]] as const) : ([["明細", "rows"], ["大きな出入り", "big"]] as const)}
        value={tab}
        onChange={(t) => onChange(month, t)}
      />

      {tab === "items" && (
        <>
          <Items key={`o${year}${month ?? ""}`} dir="out" rows={shown} prev={month === null ? prev : null} label={`${year}年`} prevLabel={prevLabel} onPick={(item) => onItem(item, "out")} />
          {flow.in > 0 && (
            <section style={{ marginTop: 6 }}>
              <h3 style={heading}>収入の中身</h3>
              <Items key={`i${year}${month ?? ""}`} dir="in" rows={shown} prev={month === null ? prev : null} label={`${year}年`} prevLabel={prevLabel} onPick={(item) => onItem(item, "in")} />
            </section>
          )}
        </>
      )}
      {tab === "rows" && <Rows key={`${year}${month ?? ""}${data.account?.bank ?? ""}`} rows={list} book={book} onRow={onRow} />}
      {tab === "big" && (
        <div>
          <MoneyRows rows={big} onPick={onRow} signed={!book} note={book ? undefined : () => undefined} />
          <p style={hintStyle}>{big.length === 0 ? "無い。" : ""}毎月決まって出るものは外してある</p>
        </div>
      )}

      {book && month === null && (
        <section style={{ marginTop: 6 }}>
          <h3 style={heading}>できごとの合計</h3>
          {events.map(({ event: e, out }, i) => (
            <button key={e.id} type="button" onClick={() => onEvent(e.id)} style={{ display: "flex", gap: 10, alignItems: "baseline", width: "100%", textAlign: "left", background: "transparent", border: "none", borderTop: i === 0 ? "none" : `1px solid ${LINE}`, padding: "10px 0", color: TEXT_MAIN, fontSize: "0.88rem" }}>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                {md(e.from)}　{e.title}
              </span>
              <span style={{ color: TEXT_SUB, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{yen(out)}円</span>
              <span aria-hidden style={{ color: TEXT_MUTED }}>›</span>
            </button>
          ))}
          {events.length === 0 && <p style={{ ...hintStyle, marginTop: 0 }}>旅行や行事ごとに、使ったお金をまとめられる。</p>}
          <button type="button" onClick={() => onEvent(null)} style={{ ...textButton, paddingBottom: 0 }}>
            ＋ できごとを足す
          </button>
        </section>
      )}
    </>
  );
};

export default YearPage;
