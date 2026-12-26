// src/components/money/MoneyPage.tsx — 家計（#/money、年表の右上から）。2026-12-26 本人が画面案から「1年を見返す」を選んだ
//
// マネフォのアプリでできる「今月あといくら」は作らない。ここは1年を見返す場所。
//   * 家計簿をつけている年：使ったお金・12か月・何に使った・大きかった出費。月を押すとその月の明細、明細を押すとその日の日記
//   * つける前の年：口座ごとの出入りだけ（カードやほかの口座が抜けていて、使ったお金として出すと少なく見えるため）。年どうしは比べない
import React, { useEffect, useMemo, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { accountsOf, bigMoves, bigSpends, byCategory, counted, findDoubles, flowOf, monthlyFlow, sortMoney, yearOf, yen, type MoneyRow } from "../../domain/money";
import { useBackClose } from "../../hooks/useBackClose";
import { useToday } from "../../hooks/useToday";
import { moneyQ, moneyStartYearQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import LoadError from "../LoadError";
import SectionHeader from "../SectionHeader";
import {
  ACCENT, cardLabelStyle, cardStyle, chipStyle, contentMaxWidth, emptyStateStyle, errorTextStyle, inputStyle, LINE_2, outerStyle, primaryButtonStyle,
  scrollAreaStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB,
} from "../uiStyles";
import { CategoryBars, MoneyRows, MonthBars, Yen } from "./common";
import MoneyImport from "./MoneyImport";

const NO_ROWS: MoneyRow[] = [];
const TOP_CATS = 8;
const card: React.CSSProperties = { ...cardStyle, marginBottom: 0 };
const label: React.CSSProperties = { ...cardLabelStyle, fontSize: "0.8rem", marginBottom: 8 };
const hint: React.CSSProperties = { margin: "8px 0 0", fontSize: "0.75rem", color: TEXT_MUTED };
const textButton: React.CSSProperties = { background: "transparent", border: "none", color: ACCENT, fontSize: "0.82rem", padding: "6px 0" };
const noteStyle: React.CSSProperties = { margin: 0, border: `1px dashed ${LINE_2}`, borderRadius: 12, padding: "10px 12px", color: TEXT_SUB, fontSize: "0.84rem" };

/** 日記を見て戻ってきたときに、同じ年・月から続ける */
let last: { year: number | null; month: number | null; bank: string | null } = { year: null, month: null, bank: null };

const Card: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section style={card}>
    <h3 style={{ ...label, marginTop: 0 }}>{title}</h3>
    {children}
  </section>
);

const Categories: React.FC<{ rows: MoneyRow[] }> = ({ rows }) => {
  const [all, setAll] = useState(false);
  const list = useMemo(() => byCategory(rows), [rows]);
  if (list.length === 0) return null;
  const rest = list.slice(TOP_CATS);
  const fold = rest.length > 1;
  return (
    <Card title="何に使った">
      <CategoryBars rows={fold && !all ? list.slice(0, TOP_CATS) : list} />
      {fold && (
        <button type="button" onClick={() => setAll(!all)} style={{ ...textButton, paddingBottom: 0 }}>
          {all ? "少なくする" : `あと${rest.length}項目（合わせて ${yen(rest.reduce((n, r) => n + r.value, 0))}円）`}
        </button>
      )}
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
          <p style={hint}>通販とカードの両方に、同じ金額・近い日付で入っている。マネフォで片方を計算対象から外して、CSVを出し直して取り込むと直る。</p>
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

const MoneyPage: React.FC<{ onBack: () => void; onDiary: (date: string) => void }> = ({ onBack, onDiary }) => {
  const store = useLifeStore();
  const live = useLive(moneyQ);
  const rows = live.data ?? NO_ROWS;
  const start = useLive(moneyStartYearQ).data;
  const today = useToday();
  const { error, run } = useSaving();
  const [pickedYear, setYear] = useState<number | null>(last.year);
  const [pickedMonth, setMonth] = useState<number | null>(last.month);
  const [pickedBank, setBank] = useState<string | null>(last.bank);
  const [importing, setImporting] = useState(false);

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
  const month = pickedMonth !== null && filled.includes(pickedMonth) ? pickedMonth : null;

  useBackClose(month !== null, () => setMonth(null));
  useBackClose(importing, () => setImporting(false));
  useEffect(() => {
    last = { year: pickedYear, month: pickedMonth, bank: pickedBank };
  }, [pickedYear, pickedMonth, pickedBank]);
  // { } で囲んで何も返さない：新しい Chrome の scrollTo は Promise を返すので、そのまま返すと React が片付けの関数だと思って呼び、画面が落ちる（2.70.1）
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [year, month]);

  const toDiary = (date: string): void => {
    if (month === null) {
      onDiary(date);
      return;
    }
    // 月の画面を閉じる「戻る」が済んでから移る。戻ってきたら同じ月を開く
    const back = month;
    setMonth(null);
    setTimeout(() => {
      last = { ...last, month: back };
      onDiary(date);
    }, 60);
  };

  const importButton = (
    <button type="button" onClick={() => setImporting(true)} style={{ ...textButton, minWidth: 64, textAlign: "right", fontSize: "0.9rem" }}>
      取り込む
    </button>
  );
  const sheet = importing && (
    <MoneyImport
      onClose={() => setImporting(false)}
      onDone={(y) => {
        setImporting(false);
        setMonth(null);
        setYear(y);
      }}
    />
  );
  const wrap = (children: React.ReactNode): React.ReactNode => (
    <div style={scrollAreaStyle}>
      <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 48, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>{children}</div>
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
        {sheet}
      </div>
    );
  }

  const flow = flowOf(shown);
  const latest = inYear.reduce((d, r) => (r.date > d ? r.date : d), "");
  const [outLabel, inLabel] = book ? ["使った", "入った"] : ["出た", "入った"];

  if (month !== null) {
    const list = sortMoney(shown.filter((r) => Number(r.date.slice(5, 7)) === month));
    const f = flowOf(list);
    const at = filled.indexOf(month);
    const arrow = (to: number | undefined, mark: string, name: string): React.ReactNode => (
      <button type="button" disabled={to === undefined} onClick={() => to !== undefined && setMonth(to)} aria-label={name} style={{ background: "transparent", border: "none", color: TEXT_SUB, fontSize: "1.4rem", padding: "2px 14px", opacity: to === undefined ? 0.25 : 1 }}>
        {mark}
      </button>
    );
    return (
      <div style={outerStyle}>
        <SectionHeader title={`${year}年`} onBack={() => setMonth(null)} backLabel="家計" />
        {wrap(
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              {arrow(filled[at - 1], "‹", "前の月")}
              <span style={{ fontSize: "1.25rem", fontWeight: 800, color: TEXT_MAIN }}>{month}月</span>
              {arrow(filled[at + 1], "›", "次の月")}
            </div>
            <div style={{ padding: "0 2px" }}>
              <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>{book ? "この月に使ったお金" : `${account?.bank}から出た`}</div>
              <Yen value={f.out} />
              <div style={{ fontSize: "0.86rem", color: TEXT_SUB }}>入った {yen(f.in)}円</div>
            </div>
            {book && <Categories key={month} rows={list} />}
            <Card title={`明細 ${list.length}件`}>
              <MoneyRows rows={list} onPick={toDiary} signed={!book} note={book ? undefined : () => undefined} />
              <p style={hint}>押すと、その日の日記へ</p>
            </Card>
          </>,
        )}
      </div>
    );
  }

  const thisYear = today.startsWith(String(year));
  const until = `${Number(latest.slice(5, 7))}/${Number(latest.slice(8, 10))}`;
  const left = flow.in - flow.out;
  const big = book ? bigSpends(shown) : bigMoves(shown);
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
          {book ? (
            <div style={{ padding: "0 2px" }}>
              <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>{thisYear ? `今年使ったお金（${until}まで）` : "1年で使ったお金"}</div>
              <Yen value={flow.out} />
              <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 16px", fontSize: "0.88rem", color: TEXT_SUB }}>
                <span>入った {yen(flow.in)}円</span>
                <span>{left >= 0 ? `残り ${yen(left)}円` : `${yen(-left)}円 足りない`}</span>
              </div>
            </div>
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
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, padding: "0 2px" }}>
                <div>
                  <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>口座に入った</div>
                  <Yen value={flow.in} size="1.3rem" />
                </div>
                <div>
                  <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>口座から出た</div>
                  <Yen value={flow.out} size="1.3rem" />
                </div>
              </div>
            </>
          )}

          <section style={card}>
            <MonthBars months={months} outLabel={outLabel} inLabel={inLabel} onPick={setMonth} />
            <p style={{ ...hint, marginTop: 4 }}>月を押すと、その月の明細</p>
          </section>

          {book && <Categories key={year} rows={shown} />}

          {big.length > 0 && (
            <Card title={book ? "大きかった出費" : "大きな出入り"}>
              <MoneyRows rows={big} onPick={toDiary} signed={!book} note={book ? undefined : () => undefined} />
              <p style={hint}>毎月同じ額のものは外してある。押すと、その日の日記へ</p>
            </Card>
          )}

          {book && <Doubles key={`d${year}`} rows={inYear} />}

          <label style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 12, fontSize: "0.78rem", color: TEXT_MUTED }}>
            家計簿をつけ始めた年
            <select value={start} onChange={(e) => void run(() => store.saveMoneyStartYear(Number(e.target.value)))} style={{ ...inputStyle, width: "auto", padding: "4px 8px", fontSize: "0.85rem" }}>
              {[...new Set([...years, start])].sort((a, b) => b - a).map((y) => (
                <option key={y} value={y}>
                  {y}年
                </option>
              ))}
            </select>
          </label>
        </>,
      )}
      {sheet}
    </div>
  );
};

export default MoneyPage;
