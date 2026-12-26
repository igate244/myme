// src/components/money/BalancePage.tsx — 残高のくわしい画面（お金の最初の画面の「くわしく」から）：口座ごと・月の終わりの残高・残高を合わせる。
// 2026-12-26 本人「残高推移が一番欲しい」。計算は domain/moneyBalance.ts、線は BalanceCurve
import React, { useMemo, useState } from "react";
import { yen } from "../../domain/money";
import { changeSince, monthEnds, monthsBefore, series, within, type Balance, type Spot } from "../../domain/moneyBalance";
import type { Anchors, BankAccount, BankBook } from "../../domain/moneyBank";
import { ACCENT, chipStyle, LINE, SURFACE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import BalanceCurve from "./BalanceCurve";
import BalanceSource from "./BalanceSource";
import { Card, cardBox, hintStyle, md, Segments, signedYen, textButton, Yen } from "./common";

const RANGES = [["1年", 12], ["3年", 36], ["5年", 60], ["ぜんぶ", null]] as const;
const MONTHS = 12;

const day = (d: string): string => d.replaceAll("-", "/");

interface Item {
  name: string;
  spots: Spot[];
}
/** 残高の推移（合計と、押して選ぶ1つずつ）。元が明細でも CSV でも同じ見せ方 */
const Trend: React.FC<{ label: string; total: Spot[]; items: Item[]; listTitle: string }> = ({ label, total, items, listTitle }) => {
  const [range, setRange] = useState<number | null>(12);
  const [item, setItem] = useState<string | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [all, setAll] = useState(false);
  const list = items.find((x) => x.name === item)?.spots ?? total;
  const now = list[list.length - 1];
  const shown = useMemo(() => within(list, range), [list, range]);
  const ends = useMemo(() => monthEnds(list), [list]);
  // いちばん古い記録より長い期間のボタンは出さない（「ぜんぶ」と同じになるため）
  const ranges = RANGES.filter(([, n]) => n === null || n === 12 || list[0].date < monthsBefore(now.date, n));
  const head = spot ?? now;
  const pick = (name: string | null): void => {
    setItem(name);
    setSpot(null);
  };
  return (
    <>
      <div style={{ padding: "0 2px" }}>
        <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>
          {item ?? label}（{day(head.date)}）
        </div>
        <Yen value={head.value} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 16px", fontSize: "0.86rem", color: TEXT_SUB, minHeight: "1.5em" }}>
          {spot
            ? spot.date !== now.date && <span>そこから今までに {signedYen(now.value - spot.value)}</span>
            : ([["1か月前", 1], ["1年前", 12]] as const).map(([name, n]) => {
                const diff = changeSince(list, n);
                return diff === null ? null : <span key={name}>{name}（{n < 12 ? md(diff.from) : day(diff.from)}）から {signedYen(diff.diff)}</span>;
              })}
        </div>
      </div>
      <section style={cardBox}>
        <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
          {ranges.map(([name, n]) => (
            <button
              key={name}
              type="button"
              aria-pressed={range === n}
              onClick={() => {
                setRange(n);
                setSpot(null);
              }}
              style={chipStyle(range === n)}
            >
              {name}
            </button>
          ))}
        </div>
        {shown.length > 1 ? <div style={{ margin: "0 -16px" }}><BalanceCurve list={list} months={range} spot={spot} onSpot={setSpot} stay edge={SURFACE} /></div> : <p style={hintStyle}>この期間は記録が1つだけ。</p>}
        <p style={{ ...hintStyle, marginTop: 4 }}>線をなぞると、その日の金額が上に出る</p>
      </section>
      {items.length > 1 && (
        <Card title={listTitle}>
          {[{ name: null, spots: total }, ...items].map((x, i) => {
            const diff = changeSince(x.spots, 12);
            const on = item === x.name;
            return (
              <button key={x.name ?? "全部"} type="button" aria-pressed={on} onClick={() => pick(x.name)} style={{ display: "flex", gap: 10, alignItems: "baseline", width: "100%", textAlign: "left", background: "transparent", border: "none", borderTop: i === 0 ? "none" : `1px solid ${LINE}`, padding: "9px 0", color: on ? ACCENT : TEXT_MAIN, fontWeight: on ? 700 : 400, fontSize: "0.88rem" }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  {x.name ?? "ぜんぶ"}
                  {diff !== null && <span style={{ display: "block", fontSize: "0.74rem", fontWeight: 400, color: TEXT_MUTED }}>{day(diff.from)}から {signedYen(diff.diff)}</span>}
                </span>
                <span style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{yen(x.spots.at(-1)?.value ?? 0)}円</span>
              </button>
            );
          })}
        </Card>
      )}
      <Card title={`月の終わりの${item ?? "残高"}`}>
        {(all ? ends : ends.slice(0, MONTHS)).map((s, i) => (
          <div key={s.date} style={{ display: "flex", gap: 10, alignItems: "baseline", padding: "7px 0", borderTop: i === 0 ? "none" : `1px solid ${LINE}`, fontVariantNumeric: "tabular-nums", fontSize: "0.86rem" }}>
            <span style={{ flex: 1, color: TEXT_SUB }}>{Number(s.date.slice(0, 4))}年{Number(s.date.slice(5, 7))}月</span>
            <span style={{ color: TEXT_MUTED, fontSize: "0.78rem", whiteSpace: "nowrap" }}>{s.diff === null ? "" : signedYen(s.diff)}</span>
            <span style={{ color: TEXT_MAIN, whiteSpace: "nowrap", minWidth: "6.5em", textAlign: "right" }}>{yen(s.value)}円</span>
          </div>
        ))}
        {ends.length > MONTHS && (
          <button type="button" onClick={() => setAll(!all)} style={{ ...textButton, paddingBottom: 0 }}>
            {all ? "少なくする" : `あと${ends.length - MONTHS}か月`}
          </button>
        )}
      </Card>
    </>
  );
};

/** 銀行口座：本人が1回入れた残高から、明細で計算する */
const BankPart: React.FC<{ book: BankBook; accounts: BankAccount[]; anchors: Anchors; onPick: (bank: string) => void }> = ({ book, accounts, anchors, onPick }) => {
  const [every, setEvery] = useState(false);
  const picked = accounts.filter((a) => anchors[a.bank] || a.likely);
  const shown = every || picked.length === 0 ? accounts : picked;
  const cuts = book.items.filter((x) => x.cut !== null);
  const has = book.total.length > 0;
  return (
    <>
      {has && <Trend label="銀行の残高" total={book.total} items={book.items} listTitle="口座ごと（押すとその推移）" />}
      <Card title={has ? "残高を合わせる" : "銀行の残高を1回だけ入れる"}>
        {!has && <p style={{ margin: "0 0 6px", fontSize: "0.86rem", color: TEXT_SUB, lineHeight: 1.7 }}>口座を押して、いまの残高を入れる。あとは取り込んだ明細から、前の残高もこれからの残高も出る。</p>}
        {shown.map((a, i) => (
          <button key={a.bank} type="button" onClick={() => onPick(a.bank)} style={{ display: "flex", gap: 10, alignItems: "baseline", width: "100%", textAlign: "left", background: "transparent", border: "none", borderTop: i === 0 ? "none" : `1px solid ${LINE}`, padding: "10px 0", color: TEXT_MAIN, fontSize: "0.88rem" }}>
            <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{a.bank}</span>
            <span style={{ color: TEXT_SUB, whiteSpace: "nowrap", fontSize: "0.82rem" }}>{anchors[a.bank] ? `${day(anchors[a.bank][anchors[a.bank].length - 1].date)}に合わせた` : has ? "まだ（合計に入っていない）" : "残高を入れる"}</span>
            <span aria-hidden style={{ color: TEXT_MUTED }}>›</span>
          </button>
        ))}
        {accounts.length > shown.length && (
          <button type="button" onClick={() => setEvery(true)} style={{ ...textButton, paddingBottom: 0 }}>
            ほかの口座も出す
          </button>
        )}
        {has && <p style={hintStyle}>銀行のアプリとちがってきたら、口座を押して入れ直す。</p>}
      </Card>
      {cuts.map((x) => (
        <p key={x.name} style={hintStyle}>
          {x.name}は、{x.cut && day(x.cut)}より前がマイナスになるので出していない。明細が足りないか、入れた残高がちがうのかも。
        </p>
      ))}
      <p style={hintStyle}>取り込んだ明細から計算した残高。明細がある期間だけで、株や投資信託、証券口座のお金は入っていない。銀行の明細がマネフォに届くまで、数日おくれることがある。</p>
    </>
  );
};

/** 株なども入れた合計：マネフォの「資産推移」の CSV */
const AllPart: React.FC<{ balance: Balance; onImport: () => void }> = ({ balance, onImport }) => {
  const total = useMemo(() => series(balance, null), [balance]);
  const items = useMemo(
    () => balance.items.map((name) => ({ name, spots: series(balance, name) })).filter((x) => x.spots.some((s) => s.value !== 0)).sort((a, b) => (b.spots.at(-1)?.value ?? 0) - (a.spots.at(-1)?.value ?? 0)),
    [balance],
  );
  const last = total[total.length - 1]?.date;
  return (
    <>
      {last && <Trend label="残高" total={total} items={items} listTitle="いまの中身（押すとその推移）" />}
      <Card title={last ? `新しい分を足す（いまは${day(last)}まで）` : "マネフォのCSVを入れる"}>
        <BalanceSource />
        <button type="button" onClick={onImport} style={{ ...textButton, display: "block", width: "100%", textAlign: "left", borderTop: `1px solid ${LINE}`, marginTop: 8, paddingBottom: 0 }}>
          出したCSVを取り込む
        </button>
        <p style={{ ...hintStyle, marginTop: 4 }}>やりたいときだけで大丈夫。間があいても、月の終わりの残高はまとめて入る。</p>
      </Card>
      <p style={hintStyle}>マネフォにつないだ口座の合計。つないでいない口座は入っていなくて、ローンなどの借りているお金も引いていない。口座を新しくつなぐと、その日から増えて見える。</p>
    </>
  );
};

const BalancePage: React.FC<{ of: "bank" | "all"; onOf: (of: "bank" | "all") => void; balance: Balance; onImport: () => void; book: BankBook; accounts: BankAccount[]; anchors: Anchors; onBank: (bank: string) => void }> = ({ of, onOf, balance, onImport, book, accounts, anchors, onBank }) => (
  <>
    <Segments wide options={[["銀行口座", "bank"], ["株なども入れた合計", "all"]] as const} value={of} onChange={onOf} />
    {of === "bank" ? <BankPart book={book} accounts={accounts} anchors={anchors} onPick={onBank} /> : <AllPart balance={balance} onImport={onImport} />}
  </>
);

export default BalancePage;
