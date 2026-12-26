// src/components/money/MoneyPage.tsx — 家計（#/money、年表の右上から）。2026-12-26 本人が画面案から「1年を見返す」を選び、同じ日に見せ方を6つ足した
//
// マネフォのアプリでできる「今月あといくら」は作らない。ここは1年を見返す場所。
//   * 家計簿として見る年：出費と収入（足し引きはしない。本人の希望）・12か月・何に使った・大きかった出費。
//     6つの見せ方は、使ってみて要らないものを消す約束なので、1つずつ外せるようにしてある：
//       1 分け方（PartBars・RowSheet） 2 去年とくらべる（Items の prev） 3 FixedPage 4 ItemPage 5 EventPage 6 SummaryPage（年表に出すのは KirokuSection）
//   * つける前の年：口座ごとの出入りだけ（カードやほかの口座が抜けていて、出費として出すと少なく見えるため）。年どうしは比べない
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { accountsOf, bigMoves, bigSpends, counted, findDoubles, flowOf, monthlyFlow, sortMoney, yearOf, yen, type MoneyRow } from "../../domain/money";
import {
  bookRows, byGap, compareItems, findFixed, findYearly, isItem, monthlyParts, NO_MARKS, outOf, partReader, partsOf, samePeriod, uncategorized, usualPerMonth,
  type Direction, type MoneyEvent,
} from "../../domain/moneyInsight";
import { useBackClose } from "../../hooks/useBackClose";
import { useToday } from "../../hooks/useToday";
import { NO_BALANCE, series } from "../../domain/moneyBalance";
import { bankAccounts, bankBook, NO_ANCHORS } from "../../domain/moneyBank";
import { moneyBalanceQ, moneyBanksQ, moneyEventsQ, moneyMarksQ, moneyQ, moneyStartYearQ } from "../../store/queries";
import { useLive, useLiveOr } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import LoadError from "../LoadError";
import SectionHeader from "../SectionHeader";
import { chipStyle, contentMaxWidth, emptyStateStyle, errorTextStyle, inputStyle, LINE, LINE_2, outerStyle, primaryButtonStyle, scrollAreaStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Card, cardBox, gapText, hintStyle, IN_COLOR, InOut, ItemList, MoneyRows, MonthBars, noteStyle, OUT_COLOR, PartBars, PartList, md, textButton } from "./common";
import BalancePage, { BalanceLine } from "./BalancePage";
import BankSheet from "./BankSheet";
import EventPage from "./EventPage";
import FixedPage from "./FixedPage";
import ItemPage from "./ItemPage";
import MoneyImport from "./MoneyImport";
import { keepPlace, readPlace, type MoneyView } from "./place";
import RowSheet from "./RowSheet";
import SummaryPage from "./SummaryPage";

const NO_ROWS: MoneyRow[] = [];
const NO_EVENTS: MoneyEvent[] = [];
const TOP_ITEMS = 8;
/** 未分類がこれより多い年とくらべるときは、ひとこと添える */
const MANY_UNCATEGORIZED = 20;

/** 何に使った・入ったお金の中身。去年があれば並べてくらべる */
const Items: React.FC<{ title: string; dir: Direction; rows: MoneyRow[]; prev: MoneyRow[] | null; label?: string; prevLabel?: string; onPick: (item: string) => void }> = ({ title, dir, rows, prev, label, prevLabel, onPick }) => {
  const [all, setAll] = useState(false);
  const [gap, setGap] = useState(false);
  const list = useMemo(() => {
    const items = compareItems(rows, prev ?? NO_ROWS, dir);
    return gap && prev ? byGap(items) : items;
  }, [rows, prev, dir, gap]);
  if (list.length === 0) return null;
  const rest = list.slice(TOP_ITEMS);
  const fold = rest.length > 1;
  const loose = dir === "out" && prev ? uncategorized(prev) : 0;
  return (
    <Card title={title}>
      {prev && (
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
    </Card>
  );
};

/** 通販とカードで二重に数えられていそうな買い物 */
const Doubles: React.FC<{ rows: MoneyRow[] }> = ({ rows }) => {
  const [open, setOpen] = useState(false);
  const pairs = useMemo(() => findDoubles(rows), [rows]);
  if (pairs.length === 0) return null;
  const sum = pairs.reduce((n, [a]) => n - a.amount, 0);
  return (
    <section style={noteStyle}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} style={{ display: "flex", gap: 8, width: "100%", textAlign: "left", background: "transparent", border: "none", padding: 0, color: "inherit" }}>
        <span style={{ flex: 1 }}>二重に数えていそうな買い物が{pairs.length}組（{yen(sum)}円）</span>
        <span style={{ color: TEXT_MUTED }}>{open ? "閉じる" : "見る"}</span>
      </button>
      {open && (
        <>
          <p style={hintStyle}>通販とカードの両方に、同じ金額・近い日付で入っている。マネフォで片方を計算対象から外して、CSVを出し直して取り込むと直る。</p>
          {pairs.map((pair) => (
            <div key={pair[0].id} style={{ marginTop: 10, paddingTop: 6, borderTop: `1px solid ${LINE_2}` }}>
              <MoneyRows rows={pair} note={(r) => r.bank} />
            </div>
          ))}
        </>
      )}
    </section>
  );
};

/** 押すと別の画面へ行く1行 */
const Go: React.FC<{ label: string; value?: string; first?: boolean; onClick: () => void }> = ({ label, value, first, onClick }) => (
  <button type="button" onClick={onClick} style={{ display: "flex", gap: 10, alignItems: "baseline", width: "100%", textAlign: "left", background: "transparent", border: "none", borderTop: first ? "none" : `1px solid ${LINE}`, padding: "10px 0", color: TEXT_MAIN, fontSize: "0.88rem" }}>
    <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{label}</span>
    {value && <span style={{ color: TEXT_SUB, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{value}</span>}
    <span aria-hidden style={{ color: TEXT_MUTED }}>›</span>
  </button>
);

const MoneyPage: React.FC<{ onBack: () => void; onDiary: (date: string) => void }> = ({ onBack, onDiary }) => {
  const store = useLifeStore();
  const live = useLive(moneyQ);
  const rows = live.data ?? NO_ROWS;
  const start = useLive(moneyStartYearQ).data;
  const marks = useLiveOr(moneyMarksQ, NO_MARKS);
  const events = useLiveOr(moneyEventsQ, NO_EVENTS);
  const balance = useLiveOr(moneyBalanceQ, NO_BALANCE);
  const anchors = useLiveOr(moneyBanksQ, NO_ANCHORS);
  const today = useToday();
  const { error, run } = useSaving();
  const [pickedYear, setYear] = useState<number | null>(readPlace().year);
  const [pickedBank, setBank] = useState<string | null>(readPlace().bank);
  const [views, setViews] = useState<MoneyView[]>(readPlace().views);
  const [sheet, setSheet] = useState<MoneyRow | null>(null);
  const [importing, setImporting] = useState(false);
  /** 残高を入れている口座 */
  const [bankSheet, setBankSheet] = useState<string | null>(null);
  /** 日記へ移る途中：積んだ履歴を片付ける間、今の画面を出したままにする */
  const [leaving, setLeaving] = useState<MoneyView | null | undefined>(undefined);

  // 残高：銀行口座は明細から、株なども入れた合計はマネフォの CSV から
  const banks = useMemo(() => bankBook(rows, anchors), [rows, anchors]);
  const bankList = useMemo(() => bankAccounts(rows), [rows]);
  const allSpots = useMemo(() => series(balance, null), [balance]);
  const sheetBank = bankList.find((a) => a.bank === bankSheet);

  const years = useMemo(() => [...new Set(rows.map(yearOf))].sort((a, b) => b - a), [rows]);
  const year = pickedYear !== null && years.includes(pickedYear) ? pickedYear : (years[0] ?? null);
  const inYear = useMemo(() => rows.filter((r) => yearOf(r) === year), [rows, year]);
  const book = year !== null && start !== undefined && year >= start;

  // つける前の年は口座を1つ選んで見る（口座どうしの振替があるので、足し合わせない）
  const accounts = useMemo(() => (book ? [] : accountsOf(inYear)), [book, inYear]);
  const account = accounts.find((a) => a.bank === pickedBank) ?? accounts[0];
  const shown = useMemo(() => (book ? counted(inYear) : (account?.rows ?? NO_ROWS)), [book, inYear, account]);
  const months = useMemo(() => monthlyFlow(shown), [shown]);
  const filled = months.flatMap((m, i) => (m.out > 0 || m.in > 0 ? [i + 1] : []));

  // 分け方・くらべる相手（家計簿として見る年だけ）
  const books = useMemo(() => bookRows(rows, start), [rows, start]);
  const fixed = useMemo(() => findFixed(books, marks), [books, marks]);
  const part = useMemo(() => partReader(fixed, marks), [fixed, marks]);
  const latest = useMemo(() => inYear.reduce((d, r) => (r.date > d ? r.date : d), ""), [inYear]);
  const newest = useMemo(() => books.reduce((d, r) => (r.date > d ? r.date : d), ""), [books]);
  const thisYear = year !== null && today.startsWith(String(year));
  const prev = useMemo(() => {
    if (!book || year === null || start === undefined || year - 1 < start || !years.includes(year - 1)) return null;
    return samePeriod(books.filter((r) => yearOf(r) === year - 1), thisYear ? latest : null);
  }, [book, year, start, years, books, thisYear, latest]);
  const unfinished = thisYear && latest ? Number(latest.slice(5, 7)) : null;
  const parts = useMemo(() => (book ? monthlyParts(shown, part) : []), [book, shown, part]);
  const usual = book ? usualPerMonth(parts, unfinished) : null;

  const back = useCallback(() => setViews((v) => v.slice(0, -1)), []);
  const go = (v: MoneyView): void => setViews((list) => [...list, v]);
  const swap = (v: MoneyView): void => setViews((list) => [...list.slice(0, -1), v]);
  // 画面は3つまで重なる（年 → 月 → 項目 など）。戻るボタンは1つずつ
  useBackClose(views.length > 0, back);
  useBackClose(views.length > 1, back);
  useBackClose(views.length > 2, back);
  useBackClose(importing, () => setImporting(false));
  useEffect(() => {
    if (leaving === undefined) keepPlace({ year: pickedYear, bank: pickedBank, views });
  }, [pickedYear, pickedBank, views, leaving]);

  const current = leaving !== undefined ? leaving : (views[views.length - 1] ?? null);
  const monthNow = current?.kind === "month" ? current.month : null;
  // { } で囲んで何も返さない：新しい Chrome の scrollTo は Promise を返すので、そのまま返すと React が片付けの関数だと思って呼び、画面が落ちる（2.70.1）
  const away = leaving !== undefined;
  useEffect(() => {
    if (!away) window.scrollTo(0, 0);
  }, [year, views.length, monthNow, away]);

  /** 日記へ。開いている画面の「戻る」を1つずつ片付けてから移る。戻ってきたら同じ画面を開く */
  const toDiary = async (date: string): Promise<void> => {
    const keep = { year: pickedYear, bank: pickedBank, views };
    const steps = views.length + (sheet ? 1 : 0);
    setLeaving(current);
    if (sheet) setSheet(null);
    for (let i = 0; i < steps; i++) {
      if (i > 0 || !sheet) setViews((v) => v.slice(0, -1));
      await new Promise((r) => setTimeout(r, 60));
    }
    keepPlace(keep);
    onDiary(date);
  };

  const importButton = (
    <button type="button" onClick={() => setImporting(true)} style={{ ...textButton, minWidth: 64, textAlign: "right", fontSize: "0.9rem" }}>
      取り込む
    </button>
  );
  const over = (
    <>
      {importing && (
        <MoneyImport
          onClose={() => setImporting(false)}
          onDone={(y) => {
            setImporting(false);
            // 残高だけを取り込んだときは、推移を開く（取り込みのシートの「戻る」が片付いてから）
            if (y === null) setTimeout(() => (current?.kind === "balance" ? swap : go)({ kind: "balance", of: "all" }), 60);
            else setYear(y);
          }}
        />
      )}
      {sheetBank && <BankSheet key={sheetBank.bank} account={sheetBank} anchors={anchors[sheetBank.bank] ?? []} spots={banks.items.find((x) => x.name === sheetBank.bank)?.spots ?? []} today={today} onClose={() => setBankSheet(null)} />}
      {sheet && <RowSheet row={sheet} part={book ? part : null} onDiary={() => void toDiary(sheet.date)} onClose={() => setSheet(null)} />}
    </>
  );
  const wrap = (children: React.ReactNode): React.ReactNode => (
    <div style={scrollAreaStyle}>
      <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 48, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>{children}</div>
    </div>
  );
  const page = (title: string, children: React.ReactNode): React.ReactNode => (
    <div style={outerStyle}>
      <SectionHeader title={title} onBack={back} backLabel={views.length > 1 ? "戻る" : "家計"} />
      {wrap(children)}
      {over}
    </div>
  );

  if (live.error || live.loading || start === undefined || year === null) {
    return (
      <div style={outerStyle}>
        <SectionHeader title="家計" onBack={onBack} backLabel="年表" action={importButton} />
        {wrap(
          live.error ? (
            <LoadError message="家計を読み込めなかった" onRetry={live.retry} />
          ) : year === null && !live.loading ? (
            <div style={emptyStateStyle}>
              <p style={{ margin: "0 0 16px" }}>マネーフォワード ME から出したCSVを取り込むと、ここで1年を見返せる。</p>
              <button type="button" onClick={() => setImporting(true)} style={primaryButtonStyle}>
                CSVを取り込む
              </button>
            </div>
          ) : (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ),
        )}
        {over}
      </div>
    );
  }

  if (current?.kind === "balance")
    return page(
      "残高の推移",
      <BalancePage of={current.of} onOf={(of) => swap({ kind: "balance", of })} balance={balance} onImport={() => setImporting(true)} book={banks} accounts={bankList} anchors={anchors} onBank={setBankSheet} />,
    );

  const until = latest ? md(latest) : "";
  const prevLabel = `${year - 1}年${thisYear ? "の同じ時期" : ""}`;

  if (current?.kind === "month" && filled.includes(current.month)) {
    const month = current.month;
    const list = sortMoney(shown.filter((r) => Number(r.date.slice(5, 7)) === month));
    const f = flowOf(list);
    const at = filled.indexOf(month);
    const arrow = (to: number | undefined, mark: string, name: string): React.ReactNode => (
      <button type="button" disabled={to === undefined} onClick={() => to !== undefined && swap({ kind: "month", month: to })} aria-label={name} style={{ background: "transparent", border: "none", color: TEXT_SUB, fontSize: "1.4rem", padding: "2px 14px", opacity: to === undefined ? 0.25 : 1 }}>
        {mark}
      </button>
    );
    return page(
      `${year}年`,
      <>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {arrow(filled[at - 1], "‹", "前の月")}
          <span style={{ fontSize: "1.25rem", fontWeight: 800, color: TEXT_MAIN }}>{month}月</span>
          {arrow(filled[at + 1], "›", "次の月")}
        </div>
        {!book && <div style={{ padding: "0 2px", fontSize: "0.8rem", color: TEXT_MUTED }}>{account?.bank}</div>}
        <InOut out={f.out} in={f.in} outLabel={book ? "出費" : "出た"} inLabel={book ? "収入" : "入った"} />
        {book && (
          <Card title="出費の中身">
            <PartList parts={partsOf(list, part)} />
          </Card>
        )}
        {book && <Items key={`o${month}`} title="何に使った" dir="out" rows={list} prev={null} onPick={(item) => go({ kind: "item", item, dir: "out", month })} />}
        <Card title={`明細 ${list.length}件`}>
          <MoneyRows rows={list} onPick={setSheet} signed={!book} note={book ? undefined : () => undefined} />
        </Card>
      </>,
    );
  }

  if (book && current?.kind === "item") {
    const { item, dir, month } = current;
    return page(
      item,
      <ItemPage
        key={`${dir}${item}`}
        dir={dir}
        rows={shown.filter((r) => isItem(r, item, dir))}
        prev={prev ? prev.filter((r) => isItem(r, item, dir)).reduce((n, r) => n + Math.abs(r.amount), 0) : null}
        partial={thisYear}
        unfinished={unfinished}
        month={month}
        onMonth={(m) => swap({ kind: "item", item, dir, month: m })}
        onRow={setSheet}
      />,
    );
  }
  if (book && current?.kind === "fixed") return page("毎月決まって出るお金", <FixedPage fixed={fixed} yearly={findYearly(books, fixed)} onRow={setSheet} />);
  if (book && current?.kind === "summary") {
    return page(`${year}年のまとめ`, <SummaryPage year={year} until={thisYear ? until : null} rows={shown} prev={prev} part={part} usual={usual} onRow={setSheet} />);
  }
  if (book && current?.kind === "event") {
    const event = events.find((e) => e.id === current.id) ?? null;
    if (event || current.id === null) {
      return page(
        "できごとの合計",
        <EventPage key={event?.id ?? "new"} event={event} rows={books} part={part} latest={newest} onRow={setSheet} onDiary={(d) => void toDiary(d)} onSaved={(id) => swap({ kind: "event", id })} onGone={back} />,
      );
    }
  }

  const flow = flowOf(shown);
  const big = book ? bigSpends(shown.filter((r) => part(r) !== "fixed")) : bigMoves(shown);
  const total = partsOf(shown, part);
  const monthly = fixed.filter((f) => f.active).reduce((n, f) => n + f.amount, 0);
  const ids = new Map(books.map((r) => [r.id, r]));
  const yearEvents = events.filter((e) => e.from.startsWith(String(year)) || e.to.startsWith(String(year)));
  const spent = (e: MoneyEvent): number => flowOf(e.ids.flatMap((id) => ids.get(id) ?? [])).out;
  return (
    <div style={outerStyle}>
      <SectionHeader title="家計" onBack={onBack} backLabel="年表" action={importButton}>
        <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 2, scrollbarWidth: "none" }}>
          {years.map((y) => (
            <button key={y} type="button" onClick={() => setYear(y)} aria-pressed={y === year} style={{ ...chipStyle(y === year), flexShrink: 0 }}>
              {y}
            </button>
          ))}
        </div>
      </SectionHeader>
      {wrap(
        <>
          {error && <p style={errorTextStyle}>{error}</p>}
          {year === years[0] &&
            (
              <section style={{ ...cardBox, paddingTop: 4, paddingBottom: 4 }}>
                {banks.total.length > 0 ? (
                  <BalanceLine first label="銀行の残高" list={banks.total} onOpen={() => go({ kind: "balance", of: "bank" })} />
                ) : (
                  <Go first label="銀行の残高の推移" value="残高を1回入れる" onClick={() => go({ kind: "balance", of: "bank" })} />
                )}
                {allSpots.length > 0 && <BalanceLine label="株なども入れた合計" list={allSpots} onOpen={() => go({ kind: "balance", of: "all" })} />}
              </section>
            )}
          {book ? (
            <>
              <InOut out={flow.out} in={flow.in} />
              <div style={{ padding: "0 2px", marginTop: -4, fontSize: "0.84rem", color: TEXT_SUB }}>
                {thisYear && <div>{until}までの分</div>}
                {prev && <div>出費は{gapText(flow.out, outOf(partsOf(prev, part)), thisYear)}</div>}
              </div>
              <section style={cardBox}>
                <PartBars months={parts} total={total} onPick={(m) => go({ kind: "month", month: m })} />
                {usual !== null && <p style={{ ...hintStyle, color: TEXT_SUB, fontSize: "0.82rem" }}>ふだんのお金は、月に{yen(Math.round(usual / 1000) * 1000)}円くらい</p>}
                <p style={{ ...hintStyle, marginTop: 4 }}>月を押すと、その月の明細</p>
              </section>
            </>
          ) : (
            <>
              <p style={noteStyle}>家計簿をつける前の年。カードなどが抜けているかもしれないから、口座の出入りだけ。</p>
              {accounts.length > 1 && (
                <div style={{ display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none" }}>
                  {accounts.map((a) => (
                    <button key={a.bank} type="button" onClick={() => setBank(a.bank)} aria-pressed={a === account} style={{ ...chipStyle(a === account), flexShrink: 0 }}>
                      {a.bank}
                    </button>
                  ))}
                </div>
              )}
              <InOut out={flow.out} in={flow.in} outLabel="口座から出た" inLabel="口座に入った" />
              <section style={cardBox}>
                <MonthBars months={months} outLabel="出た" inLabel="入った" onPick={(m) => go({ kind: "month", month: m })} />
                <p style={{ ...hintStyle, marginTop: 4 }}>月を押すと、その月の明細</p>
              </section>
            </>
          )}

          {book && (
            <section style={{ ...cardBox, paddingTop: 4, paddingBottom: 4 }}>
              <Go first label="毎月決まって出るお金" value={`いま 月${yen(monthly)}円`} onClick={() => go({ kind: "fixed" })} />
              <Go label={`${year}年のまとめ`} onClick={() => go({ kind: "summary" })} />
            </section>
          )}

          {book && <Items key={`o${year}`} title="何に使った" dir="out" rows={shown} prev={prev} label={`${year}年`} prevLabel={prevLabel} onPick={(item) => go({ kind: "item", item, dir: "out", month: null })} />}
          {book && <Items key={`i${year}`} title="収入の中身" dir="in" rows={shown} prev={prev} label={`${year}年`} prevLabel={prevLabel} onPick={(item) => go({ kind: "item", item, dir: "in", month: null })} />}

          {big.length > 0 && (
            <Card title={book ? "大きかった出費" : "大きな出入り"}>
              <MoneyRows rows={big} onPick={setSheet} signed={!book} note={book ? undefined : () => undefined} />
              <p style={hintStyle}>毎月決まって出るものは外してある</p>
            </Card>
          )}

          {book && (
            <Card title="できごとの合計">
              {yearEvents.map((e, i) => (
                <Go key={e.id} first={i === 0} label={`${md(e.from)}　${e.title}`} value={`${yen(spent(e))}円`} onClick={() => go({ kind: "event", id: e.id })} />
              ))}
              {yearEvents.length === 0 && <p style={{ ...hintStyle, marginTop: 0 }}>旅行や行事ごとに、使ったお金をまとめられる。</p>}
              <button type="button" onClick={() => go({ kind: "event", id: null })} style={{ ...textButton, paddingBottom: 0 }}>
                ＋ できごとを足す
              </button>
            </Card>
          )}

          {book && <Doubles key={`d${year}`} rows={inYear} />}

          <label style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 12, fontSize: "0.78rem", color: TEXT_MUTED }}>
            家計簿として見るのは
            <select value={start} onChange={(e) => void run(() => store.saveMoneyStartYear(Number(e.target.value)))} style={{ ...inputStyle, width: "auto", padding: "4px 8px", fontSize: "0.85rem" }}>
              {[...new Set([...years, start])].sort((a, b) => b - a).map((y) => (
                <option key={y} value={y}>
                  {y}年
                </option>
              ))}
            </select>
            から
          </label>
        </>,
      )}
      {over}
    </div>
  );
};

export default MoneyPage;
