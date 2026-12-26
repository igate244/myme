// src/components/money/MoneyPage.tsx — 「資産」のタブ（#/money。はじめの名前は「お金」）。2026-12-26 本人が画面案から「残高が主役」を選んで作り直した（前は年表の右上の「家計」）
//
// マネフォのアプリでできる「今月あといくら」は作らない。ここは残高の流れと、1年を見返す場所。
//   * 最初の画面（MoneyTop）：残高の大きな数字と線、下に入口4つ。奥の画面は1段か2段まで
//   * 奥：1年の出入り（YearPage → ItemPage）、残高のくわしい画面（BalancePage）、毎月決まって出る（FixedPage）、できごと（EventPage）、1年のまとめ（SummaryPage）
//   * 右上の「取り込む」：CSV の取り込みと、二重かもの知らせ・家計簿として見る最初の年
// 見せ方6つ（分け方・去年とくらべる・決まって出る・項目の中・できごと・まとめ）は、使ってみて要らないものを消す約束なので、1つずつ外せるようにしてある。
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { findDoubles, flowOf, yearOf, yen, type MoneyRow } from "../../domain/money";
import { bookRows, findFixed, findYearly, isItem, NO_MARKS, partReader, type MoneyEvent } from "../../domain/moneyInsight";
import { useBackClose } from "../../hooks/useBackClose";
import { useToday } from "../../hooks/useToday";
import { NO_BALANCE, series } from "../../domain/moneyBalance";
import { bankAccounts, bankBook, NO_ANCHORS } from "../../domain/moneyBank";
import { onTabAgain } from "../../navigation";
import { moneyBalanceQ, moneyBanksQ, moneyEventsQ, moneyMarksQ, moneyQ, moneyStartYearQ } from "../../store/queries";
import { useLive, useLiveOr } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import LoadError from "../LoadError";
import SectionHeader from "../SectionHeader";
import { contentMaxWidth, errorTextStyle, fixedHeaderStyle, inputStyle, LINE_2, outerStyle, pageTitleStyle, scrollAreaStyle, secondaryButtonStyle, TEXT_MUTED } from "../uiStyles";
import { hintStyle, md, MoneyRows, noteStyle, YearTitle } from "./common";
import BalancePage from "./BalancePage";
import BankSheet from "./BankSheet";
import EventPage from "./EventPage";
import FixedPage from "./FixedPage";
import ItemPage from "./ItemPage";
import MoneyImport from "./MoneyImport";
import MoneyTop, { showBalanceOf } from "./MoneyTop";
import { keepPlace, takePlace, type MoneyView } from "./place";
import RowSheet from "./RowSheet";
import SummaryPage from "./SummaryPage";
import { readYear } from "./yearData";
import YearPage from "./YearPage";

const NO_ROWS: MoneyRow[] = [];
const NO_EVENTS: MoneyEvent[] = [];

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
              <MoneyRows rows={pair} note={(r) => `${r.date.slice(0, 4)}年　${r.bank}`} />
            </div>
          ))}
        </>
      )}
    </section>
  );
};

/** 家計簿として見る最初の年 */
const StartYear: React.FC<{ start: number; years: number[] }> = ({ start, years }) => {
  const store = useLifeStore();
  const { error, run } = useSaving();
  return (
    <div>
      <label style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: "0.78rem", color: TEXT_MUTED }}>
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
      {error && <p style={errorTextStyle}>{error}</p>}
    </div>
  );
};

const MoneyPage: React.FC<{ onDiary: (date: string) => void }> = ({ onDiary }) => {
  const live = useLive(moneyQ);
  const rows = live.data ?? NO_ROWS;
  const start = useLive(moneyStartYearQ).data;
  const marks = useLiveOr(moneyMarksQ, NO_MARKS);
  const events = useLiveOr(moneyEventsQ, NO_EVENTS);
  const balance = useLiveOr(moneyBalanceQ, NO_BALANCE);
  const anchors = useLiveOr(moneyBanksQ, NO_ANCHORS);
  const today = useToday();
  const [from] = useState(takePlace);
  const [pickedYear, setYear] = useState<number | null>(from.year);
  const [pickedBank, setBank] = useState<string | null>(from.bank);
  const [views, setViews] = useState<MoneyView[]>(from.views);
  const [sheet, setSheet] = useState<MoneyRow | null>(null);
  const [importing, setImporting] = useState(false);
  /** 残高を入れている口座 */
  const [bankSheet, setBankSheet] = useState<string | null>(null);
  /** 残高だけを取り込んだあと、最初の画面を「株なども」で出し直す */
  const [heroKey, setHeroKey] = useState(0);
  /** 日記へ移る途中：積んだ履歴を片付ける間、今の画面を出したままにする */
  const [leaving, setLeaving] = useState<MoneyView | null | undefined>(undefined);

  // 残高：銀行口座は明細から、株なども入れた合計はマネフォの CSV から
  const banks = useMemo(() => bankBook(rows, anchors), [rows, anchors]);
  const bankList = useMemo(() => bankAccounts(rows), [rows]);
  const allSpots = useMemo(() => series(balance, null), [balance]);
  const sheetBank = bankList.find((a) => a.bank === bankSheet);

  // 分け方・くらべる相手（家計簿として見る年だけ）
  const years = useMemo(() => [...new Set(rows.map(yearOf))].sort((a, b) => b - a), [rows]);
  const books = useMemo(() => bookRows(rows, start), [rows, start]);
  const bookYears = useMemo(() => years.filter((y) => start !== undefined && y >= start), [years, start]);
  const fixed = useMemo(() => findFixed(books, marks), [books, marks]);
  const part = useMemo(() => partReader(fixed, marks), [fixed, marks]);
  const newest = useMemo(() => books.reduce((d, r) => (r.date > d ? r.date : d), ""), [books]);

  const top = years[0] ?? null;
  const year = pickedYear !== null && years.includes(pickedYear) ? pickedYear : top;
  const read = useCallback((y: number | null) => (y === null || start === undefined ? null : readYear({ rows, books, year: y, start, part, bank: pickedBank, today })), [rows, books, start, part, pickedBank, today]);
  const topData = useMemo(() => read(top), [read, top]);
  const data = useMemo(() => (year === top ? topData : read(year)), [read, year, top, topData]);

  const ids = useMemo(() => new Map(books.map((r) => [r.id, r])), [books]);
  const spent = (e: MoneyEvent): number => flowOf(e.ids.flatMap((id) => ids.get(id) ?? [])).out;
  const lastEvent = events.reduce<MoneyEvent | null>((a, e) => (a === null || e.from > a.from ? e : a), null);

  const back = useCallback(() => setViews((v) => v.slice(0, -1)), []);
  const go = (v: MoneyView): void => setViews((list) => [...list, v]);
  const swap = (v: MoneyView): void => setViews((list) => [...list.slice(0, -1), v]);
  /** 最初の画面から、いちばん新しい年の画面を開く */
  const openTop = (v: MoneyView): void => {
    setYear(null);
    go(v);
  };
  // 画面は2つまで重なる（年 → 項目 など）。戻るボタンは1つずつ
  useBackClose(views.length > 0, back);
  useBackClose(views.length > 1, back);
  useBackClose(importing, () => setImporting(false));
  // 下の「資産」をもう一度押したら、最初の画面へ
  useEffect(() => onTabAgain((view) => view === "money" && setViews([])), []);

  const current = leaving !== undefined ? leaving : (views[views.length - 1] ?? null);
  // { } で囲んで何も返さない：新しい Chrome の scrollTo は Promise を返すので、そのまま返すと React が片付けの関数だと思って呼び、画面が落ちる（2.70.1）
  const away = leaving !== undefined;
  useEffect(() => {
    if (!away) window.scrollTo(0, 0);
  }, [year, views.length, current?.kind, away]);

  /** 日記へ。重なった画面の「戻る」を片付けてから移る。日記から戻ってきたら同じ画面を開く */
  const toDiary = (date: string): void => {
    const keep = { year: pickedYear, bank: pickedBank, views };
    setLeaving(current);
    setSheet(null);
    setViews([]);
    setTimeout(() => {
      keepPlace(keep);
      onDiary(date);
    }, 80);
  };

  const over = (
    <>
      {importing && (
        <MoneyImport
          onClose={() => setImporting(false)}
          onDone={(y) => {
            setImporting(false);
            // 残高だけを取り込んだときは、その線を出す
            if (y === null) {
              showBalanceOf("all");
              setHeroKey((n) => n + 1);
              if (current?.kind === "balance") swap({ kind: "balance", of: "all" });
            } else setYear(null);
          }}
        >
          {books.length > 0 && <Doubles rows={books} />}
          {start !== undefined && years.length > 0 && <StartYear start={start} years={years} />}
        </MoneyImport>
      )}
      {sheetBank && <BankSheet key={sheetBank.bank} account={sheetBank} anchors={anchors[sheetBank.bank] ?? []} spots={banks.items.find((x) => x.name === sheetBank.bank)?.spots ?? []} today={today} onClose={() => setBankSheet(null)} />}
      {sheet && <RowSheet row={sheet} part={start !== undefined && yearOf(sheet) >= start ? part : null} onDiary={() => toDiary(sheet.date)} onClose={() => setSheet(null)} />}
    </>
  );
  const wrap = (children: React.ReactNode, gap = 12): React.ReactNode => (
    <div style={scrollAreaStyle}>
      <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 32, display: "flex", flexDirection: "column", gap, minWidth: 0 }}>{children}</div>
    </div>
  );
  const page = (title: React.ReactNode, children: React.ReactNode): React.ReactElement => (
    <div style={outerStyle}>
      <SectionHeader title={title} onBack={back} backLabel={views.length > 1 ? "戻る" : "資産"} />
      {wrap(children)}
      {over}
    </div>
  );

  if (current?.kind === "balance") {
    return page(
      "残高",
      <BalancePage of={current.of} onOf={(of) => swap({ kind: "balance", of })} balance={balance} onImport={() => setImporting(true)} book={banks} accounts={bankList} anchors={anchors} onBank={setBankSheet} />,
    );
  }

  if (data && year !== null) {
    const { book } = data;
    if (current?.kind === "year") {
      return page(
        <YearTitle
          year={year}
          years={years}
          onYear={(y) => {
            setYear(y);
            swap({ kind: "year", month: null, tab: current.tab });
          }}
        />,
        <YearPage
          data={data}
          part={part}
          month={current.month}
          tab={current.tab}
          onChange={(month, tab) => swap({ kind: "year", month, tab })}
          onBank={setBank}
          onItem={(item, dir) => go({ kind: "item", item, dir, month: current.month })}
          onRow={setSheet}
          events={events.filter((e) => e.from.startsWith(String(year)) || e.to.startsWith(String(year))).map((event) => ({ event, out: spent(event) }))}
          onEvent={(id) => go({ kind: "event", id })}
        />,
      );
    }
    if (book && current?.kind === "item") {
      const { item, dir, month } = current;
      return page(
        item,
        <ItemPage
          key={`${dir}${item}`}
          dir={dir}
          rows={data.rows.filter((r) => isItem(r, item, dir))}
          prev={data.prev ? data.prev.filter((r) => isItem(r, item, dir)).reduce((n, r) => n + Math.abs(r.amount), 0) : null}
          partial={data.now}
          unfinished={data.unfinished}
          month={month}
          onMonth={(m) => swap({ kind: "item", item, dir, month: m })}
          onRow={setSheet}
        />,
      );
    }
    if (current?.kind === "fixed") return page("毎月決まって出るお金", <FixedPage fixed={fixed} yearly={findYearly(books, fixed)} onRow={setSheet} />);
    if (book && current?.kind === "summary") {
      return page(
        <YearTitle year={year} years={bookYears} onYear={setYear} />,
        <SummaryPage year={year} until={data.now && data.latest ? md(data.latest) : null} rows={data.rows} prev={data.prev} part={part} usual={data.usual} onRow={setSheet} />,
      );
    }
    if (current?.kind === "event") {
      const event = events.find((e) => e.id === current.id) ?? null;
      if (event || current.id === null) {
        return page(
          "できごとの合計",
          <EventPage key={event?.id ?? "new"} event={event} rows={books} part={part} latest={newest} onRow={setSheet} onDiary={toDiary} onSaved={(id) => swap({ kind: "event", id })} onGone={back} />,
        );
      }
    }
  }

  const topFlow = topData ? flowOf(topData.rows) : null;
  return (
    <div style={outerStyle}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", alignItems: "center", gap: 10 }}>
          <h1 style={{ ...pageTitleStyle, flex: 1 }}>資産</h1>
          <button type="button" onClick={() => setImporting(true)} style={{ ...secondaryButtonStyle, padding: "5px 14px", fontSize: "0.8rem" }}>
            取り込む
          </button>
        </div>
      </div>
      {wrap(
        live.error ? (
          <LoadError message="お金の記録を読み込めなかった" onRetry={live.retry} />
        ) : live.loading || start === undefined ? (
          <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
        ) : (
          <MoneyTop
            key={heroKey}
            bank={banks.total}
            all={allSpots}
            onDetail={(of) => (of === "bank" && rows.length === 0 ? setImporting(true) : go({ kind: "balance", of }))}
            year={topData && topFlow ? { year: topData.year, book: topData.book, out: topFlow.out, in: topFlow.in, parts: topData.parts } : null}
            onYear={() => openTop({ kind: "year", month: null, tab: "items" })}
            monthly={fixed.filter((f) => f.active).reduce((n, f) => n + f.amount, 0)}
            onFixed={() => openTop({ kind: "fixed" })}
            event={lastEvent && { id: lastEvent.id, title: lastEvent.title, out: spent(lastEvent) }}
            onEvent={(id) => openTop({ kind: "event", id })}
            bookYears={bookYears}
            onSummary={() => openTop({ kind: "summary" })}
          />
        ),
        10,
      )}
      {over}
    </div>
  );
};

export default MoneyPage;
