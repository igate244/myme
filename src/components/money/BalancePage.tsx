// src/components/money/BalancePage.tsx — 残高の推移（2026-12-26 本人「残高推移が一番欲しい」）。計算は domain/moneyBalance.ts
import React, { useMemo, useRef, useState } from "react";
import { axisTicks, shortYen, yen } from "../../domain/money";
import { changeSince, monthEnds, monthsBefore, series, thin, type Balance, type Spot } from "../../domain/moneyBalance";
import type { Anchors, BankAccount, BankBook } from "../../domain/moneyBank";
import { ACCENT, chipStyle, LINE, LINE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import BalanceSource from "./BalanceSource";
import { Card, cardBox, hintStyle, md, textButton, Yen } from "./common";

const LINE_COLOR = "#1f9e95";
const RANGES = [["1年", 12], ["3年", 36], ["5年", 60], ["ぜんぶ", null]] as const;
const W = 340;
const H = 170;
const PAD = { left: 44, right: 8, top: 10, bottom: 22 };
const MONTHS = 12;

const signed = (n: number): string => `${n > 0 ? "＋" : n < 0 ? "−" : "±"}${yen(Math.abs(n))}円`;
const day = (d: string): string => d.replaceAll("-", "/");
const time = (d: string): number => Date.parse(d);

/** 横の目もり：1年ちょっとまでは月、それより長ければ年 */
const xMarks = (from: string, to: string): Array<{ at: number; text: string }> => {
  const [y0, y1] = [Number(from.slice(0, 4)), Number(to.slice(0, 4))];
  const months = (y1 - y0) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));
  if (months <= 15) {
    const step = months <= 6 ? 1 : 3;
    return Array.from({ length: months }, (_, i) => i + 1)
      .map((i) => new Date(Date.UTC(y0, Number(from.slice(5, 7)) - 1 + i, 1)))
      .filter((d) => d.getUTCMonth() % step === 0)
      .map((d) => ({ at: d.getTime(), text: `${d.getUTCMonth() + 1}月` }));
  }
  const step = Math.ceil((y1 - y0) / 6);
  return Array.from({ length: y1 - y0 }, (_, i) => y0 + 1 + i).filter((y) => (y1 - y) % step === 0).map((y) => ({ at: Date.UTC(y, 0, 1), text: String(y) }));
};

/** 残高の線。なぞると、その日の金額が出る */
const BalanceChart: React.FC<{ list: Spot[]; onSpot: (s: Spot | null) => void; spot: Spot | null }> = ({ list, onSpot, spot }) => {
  const ref = useRef<SVGSVGElement>(null);
  const points = useMemo(() => thin(list, 240), [list]);
  const [first, last] = [points[0], points[points.length - 1]];
  const ticks = axisTicks(Math.max(...points.map((p) => p.value)));
  const max = ticks[ticks.length - 1];
  const min = Math.min(0, ...points.map((p) => p.value));
  const span = Math.max(1, time(last.date) - time(first.date));
  const x = (at: number): number => PAD.left + ((at - time(first.date)) / span) * (W - PAD.left - PAD.right);
  const y = (v: number): number => PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(time(p.date)).toFixed(1)} ${y(p.value).toFixed(1)}`).join("");
  const at = (e: React.PointerEvent): void => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    onSpot(points.reduce((a, b) => (Math.abs(x(time(b.date)) - px) < Math.abs(x(time(a.date)) - px) ? b : a)));
  };
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${day(first.date)}から${day(last.date)}までの残高`} onPointerDown={at} onPointerMove={at} style={{ display: "block", width: "100%", touchAction: "pan-y" }}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? LINE_2 : LINE} />
          <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={TEXT_MUTED}>{shortYen(t)}</text>
        </g>
      ))}
      {xMarks(first.date, last.date).map((m) => (
        <text key={m.at} x={x(m.at)} y={H - 6} textAnchor="middle" fontSize="11" fill={TEXT_MUTED}>{m.text}</text>
      ))}
      <path d={`${path}L${x(time(last.date)).toFixed(1)} ${y(0)}L${PAD.left} ${y(0)}Z`} fill={LINE_COLOR} opacity="0.12" />
      <path d={path} fill="none" stroke={LINE_COLOR} strokeWidth="2" strokeLinejoin="round" />
      {spot && (
        <g>
          <line x1={x(time(spot.date))} x2={x(time(spot.date))} y1={PAD.top} y2={H - PAD.bottom} stroke={TEXT_SUB} strokeDasharray="3 3" />
          <circle cx={x(time(spot.date))} cy={y(spot.value)} r="4.5" fill={LINE_COLOR} stroke="#1d1b16" strokeWidth="2" />
        </g>
      )}
    </svg>
  );
};

/** 家計のいちばん上に出す残高。押すと推移の画面へ */
export const BalanceLine: React.FC<{ label: string; list: Spot[]; first?: boolean; onOpen: () => void }> = ({ label, list, first, onOpen }) => {
  const now = list[list.length - 1];
  const year = thin(list.filter((s) => s.date >= monthsBefore(now.date, 12)), 60);
  const diff = changeSince(list, 1);
  const values = year.map((s) => s.value);
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  const line = year.map((s, i) => `${i ? "L" : "M"}${((i / Math.max(1, year.length - 1)) * 96 + 2).toFixed(1)} ${(30 - ((s.value - lo) / Math.max(1, hi - lo)) * 26).toFixed(1)}`).join("");
  return (
    <button type="button" onClick={onOpen} style={{ background: "transparent", border: "none", borderTop: first ? "none" : `1px solid ${LINE}`, padding: "10px 0", display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", color: "inherit" }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: "0.8rem", color: TEXT_MUTED }}>{label}（{day(now.date)}）</span>
        <Yen value={now.value} size="1.35rem" />
        {diff !== null && <span style={{ display: "block", fontSize: "0.78rem", color: TEXT_SUB }}>{md(diff.from)}から {signed(diff.diff)}</span>}
      </span>
      <svg viewBox="0 0 100 34" aria-hidden="true" style={{ width: 100, height: 34, flexShrink: 0 }}>
        <path d={line} fill="none" stroke={LINE_COLOR} strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <span aria-hidden style={{ color: TEXT_MUTED }}>›</span>
    </button>
  );
};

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
  const shown = useMemo(() => (range === null ? list : list.filter((s) => s.date >= monthsBefore(now.date, range))), [list, range, now]);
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
            ? spot.date !== now.date && <span>そこから今までに {signed(now.value - spot.value)}</span>
            : ([["1か月前", 1], ["1年前", 12]] as const).map(([name, n]) => {
                const diff = changeSince(list, n);
                return diff === null ? null : <span key={name}>{name}（{n < 12 ? md(diff.from) : day(diff.from)}）から {signed(diff.diff)}</span>;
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
        {shown.length > 1 ? <BalanceChart list={shown} spot={spot} onSpot={setSpot} /> : <p style={hintStyle}>この期間は記録が1つだけ。</p>}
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
                  {diff !== null && <span style={{ display: "block", fontSize: "0.74rem", fontWeight: 400, color: TEXT_MUTED }}>{day(diff.from)}から {signed(diff.diff)}</span>}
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
            <span style={{ color: TEXT_MUTED, fontSize: "0.78rem", whiteSpace: "nowrap" }}>{s.diff === null ? "" : signed(s.diff)}</span>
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
    <div style={{ display: "flex", gap: 6 }}>
      {([["bank", "銀行口座"], ["all", "株なども入れた合計"]] as const).map(([k, name]) => (
        <button key={k} type="button" aria-pressed={of === k} onClick={() => of !== k && onOf(k)} style={chipStyle(of === k)}>
          {name}
        </button>
      ))}
    </div>
    {of === "bank" ? <BankPart book={book} accounts={accounts} anchors={anchors} onPick={onBank} /> : <AllPart balance={balance} onImport={onImport} />}
  </>
);

export default BalancePage;
