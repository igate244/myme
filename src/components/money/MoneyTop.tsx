// src/components/money/MoneyTop.tsx — 「資産」のタブを開いた最初の画面（2026-12-26 本人が3案から「残高が主役」を選んだ）
//
// 上半分は残高の大きな数字と線だけ。下に、奥の画面への入口を4つ（1年の出入り・毎月決まって出る・できごと・1年のまとめ）。
import React, { useMemo, useState } from "react";
import { changeSince, type Spot } from "../../domain/moneyBalance";
import type { Parts } from "../../domain/moneyInsight";
import { LINE_2, primaryButtonStyle, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import BalanceCurve from "./BalanceCurve";
import { InOut, md, Segments, signedYen, TinyBars, Yen } from "./common";

type Of = "bank" | "all";
/** 見ていたほう（銀行／株なども）は、アプリを閉じるまで覚えておく */
let lastOf: Of | null = null;
export const showBalanceOf = (of: Of): void => {
  lastOf = of;
};

const tile: React.CSSProperties = { display: "block", width: "100%", textAlign: "left", background: SURFACE_2, border: "none", borderRadius: 16, padding: "12px 14px", color: TEXT_MAIN, minWidth: 0 };
const half: React.CSSProperties = { ...tile, width: "auto", flex: "1 1 0" };
const go = <span aria-hidden style={{ color: TEXT_MUTED, flexShrink: 0 }}>›</span>;
const ymd = (d: string): string => d.replaceAll("-", "/");

const Hero: React.FC<{ bank: Spot[]; all: Spot[]; hasRows: boolean; onDetail: (of: Of) => void }> = ({ bank, all, hasRows, onDetail }) => {
  const [picked, setPicked] = useState<Of | null>(lastOf);
  const [months, setMonths] = useState<12 | null>(12);
  const [spot, setSpot] = useState<Spot | null>(null);
  const of: Of = picked ?? (bank.length === 0 && all.length > 0 ? "all" : "bank");
  const list = of === "bank" ? bank : all;
  const now = list.at(-1);
  // 1年分たまるまでは、1か月前とくらべる
  const diff = useMemo(() => {
    const year = changeSince(list, 12);
    if (year) return { name: "1年前", ...year };
    const month = changeSince(list, 1);
    return month && { name: "1か月前", ...month };
  }, [list]);
  const head = spot ?? now;
  return (
    <section aria-label="残高">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
        <Segments
          options={[["銀行", "bank"], ["株なども", "all"]] as const}
          value={of}
          onChange={(v) => {
            lastOf = v;
            setPicked(v);
            setSpot(null);
          }}
        />
        {now && <Segments options={[["1年", 12], ["ぜんぶ", null]] as const} value={months} onChange={setMonths} />}
      </div>
      {!now || !head ? (
        <div style={{ border: `1px dashed ${LINE_2}`, borderRadius: 16, padding: "22px 16px", textAlign: "center", color: TEXT_SUB, fontSize: "0.88rem", lineHeight: 1.8 }}>
          <p style={{ margin: "0 0 14px" }}>
            {of === "all" ? "マネフォの残高のCSVを入れると、株なども入れた残高の線がここに出る。" : hasRows ? "口座のいまの残高を1回だけ入れると、残高の線がここに出る。" : "マネフォの明細を取り込んで、口座の残高を1回入れると、残高の線がここに出る。"}
          </p>
          <button type="button" onClick={() => onDetail(of)} style={{ ...primaryButtonStyle, width: "auto", padding: "10px 22px" }}>
            {of === "all" ? "CSVの出し方を見る" : hasRows ? "残高を入れる" : "CSVを取り込む"}
          </button>
        </div>
      ) : (
        <>
          <Yen value={head.value} size="2.75rem" />
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, fontSize: "0.86rem", color: TEXT_SUB, minHeight: "1.9em" }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              {spot ? (
                ymd(spot.date)
              ) : (
                <>
                  {diff && (
                    <>
                      {diff.name}より <strong style={{ color: TEXT_MAIN, fontVariantNumeric: "tabular-nums" }}>{signedYen(diff.diff)}</strong>
                    </>
                  )}
                  <span style={{ color: TEXT_MUTED, fontSize: "0.78rem", marginLeft: diff ? 10 : 0, whiteSpace: "nowrap" }}>{md(now.date)}まで</span>
                </>
              )}
            </span>
            <button type="button" onClick={() => onDetail(of)} style={{ background: "transparent", border: "none", color: TEXT_SUB, fontSize: "0.8rem", padding: "4px 0", whiteSpace: "nowrap", flexShrink: 0 }}>
              くわしく ›
            </button>
          </div>
          {/* 線は画面の端から端まで */}
          <div style={{ margin: "0 -16px" }}>
            <BalanceCurve list={list} months={months} spot={spot} onSpot={setSpot} />
          </div>
        </>
      )}
    </section>
  );
};

export interface TopYear {
  year: number;
  book: boolean;
  out: number;
  in: number;
  parts: Parts[];
}

const MoneyTop: React.FC<{
  bank: Spot[];
  all: Spot[];
  onDetail: (of: Of) => void;
  /** いちばん新しい年（明細が無ければ null） */
  year: TopYear | null;
  onYear: () => void;
  monthly: number;
  onFixed: () => void;
  /** いちばん新しい、できごと */
  event: { id: string; title: string; out: number } | null;
  onEvent: (id: string | null) => void;
  bookYears: number[];
  onSummary: () => void;
}> = ({ bank, all, onDetail, year, onYear, monthly, onFixed, event, onEvent, bookYears, onSummary }) => (
  <>
    <Hero bank={bank} all={all} hasRows={year !== null} onDetail={onDetail} />
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {year && (
        <button type="button" onClick={onYear} style={tile}>
          <span style={{ display: "flex", justifyContent: "space-between", marginBottom: year.book ? 4 : 0, fontSize: "0.88rem" }}>
            <strong>
              {year.year}年の{year.book ? "出入り" : "口座の出入り"}
            </strong>
            {go}
          </span>
          {year.book && (
            <>
              <InOut out={year.out} in={year.in} size="1.2rem" />
              <TinyBars months={year.parts} />
            </>
          )}
        </button>
      )}
      {bookYears.length > 0 && (
        <>
          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" onClick={onFixed} style={half}>
              <span style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: "0.78rem", color: TEXT_SUB }}>
                <span>毎月決まって出る</span>
                {go}
              </span>
              <Yen value={monthly} size="1.2rem" />
            </button>
            <button type="button" onClick={() => onEvent(event?.id ?? null)} style={half}>
              <span style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: "0.78rem", color: TEXT_SUB }}>
                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{event?.title ?? "できごとの合計"}</span>
                {go}
              </span>
              {event ? <Yen value={event.out} size="1.2rem" /> : <span style={{ fontSize: "0.86rem", color: TEXT_SUB, lineHeight: 1.9 }}>＋ 旅行などを足す</span>}
            </button>
          </div>
          <button type="button" onClick={onSummary} style={{ ...tile, display: "flex", alignItems: "baseline", gap: 8 }}>
            <strong style={{ flex: 1, fontSize: "0.88rem" }}>1年のまとめ</strong>
            <span style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>{bookYears.slice(0, 3).join("・")}</span>
            {go}
          </button>
        </>
      )}
    </div>
  </>
);

export default MoneyTop;
