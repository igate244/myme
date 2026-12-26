// src/components/money/FixedPage.tsx — 毎月決まって出るお金の一覧（6つのうちの3）
import React, { useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { yen, type MoneyRow } from "../../domain/money";
import { dropFixed, type FixedCost, type YearlyCost } from "../../domain/moneyInsight";
import { useSaving } from "../../store/useSaving";
import { errorTextStyle, LINE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, ACCENT } from "../uiStyles";
import { Card, hintStyle, InOut, MoneyRows, textButton } from "./common";

const monthText = (m: string): string => `${Number(m.slice(0, 4))}年${Number(m.slice(5, 7))}月`;
const under = (f: FixedCost): string => {
  if (!f.active) return `${monthText(f.last)}が最後`;
  if (f.change) return `${monthText(f.change.month)}から ${yen(Math.abs(f.change.diff))}円${f.change.diff > 0 ? "上がった" : "下がった"}`;
  return `毎月${f.day}日ごろ${f.average ? "・平均" : ""}`;
};

const FixedRow: React.FC<{ f: FixedCost; first: boolean; onRow: (r: MoneyRow) => void }> = ({ f, first, onRow }) => {
  const store = useLifeStore();
  const { saving, error, run } = useSaving();
  const [open, setOpen] = useState(false);
  return (
    <div style={{ borderTop: first ? "none" : `1px solid ${LINE}` }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} style={{ display: "flex", gap: 10, alignItems: "baseline", width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "9px 0", color: "inherit" }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: "0.88rem", color: TEXT_MAIN, overflowWrap: "anywhere", lineHeight: 1.45 }}>{f.name}</span>
          <span style={{ display: "block", fontSize: "0.74rem", color: f.active && f.change ? ACCENT : TEXT_MUTED }}>{under(f)}</span>
        </span>
        <span style={{ fontSize: "0.9rem", color: f.active ? TEXT_MAIN : TEXT_SUB, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{yen(f.amount)}</span>
      </button>
      {open && (
        <div style={{ paddingLeft: 12, paddingBottom: 6 }}>
          <MoneyRows rows={[...f.rows].reverse().slice(0, 6)} onPick={onRow} note={() => undefined} />
          <button type="button" disabled={saving} onClick={() => void run(() => store.changeMoneyMarks((m) => dropFixed(m, f.key)))} style={textButton}>
            この一覧から外す
          </button>
          {error && <p style={errorTextStyle}>{error}</p>}
        </div>
      )}
    </div>
  );
};

const FixedPage: React.FC<{ fixed: FixedCost[]; yearly: YearlyCost[]; onRow: (r: MoneyRow) => void }> = ({ fixed, yearly, onRow }) => {
  const active = fixed.filter((f) => f.active);
  const gone = fixed.filter((f) => !f.active);
  const month = active.reduce((n, f) => n + f.amount, 0);
  return (
    <>
      <InOut outLabel="1か月" out={month} inLabel="1年にすると" in={month * 12} />
      {active.length > 0 ? (
        <Card title={`続いているもの ${active.length}件`}>
          {active.map((f, i) => (
            <FixedRow key={f.key} f={f} first={i === 0} onRow={onRow} />
          ))}
        </Card>
      ) : (
        <p style={hintStyle}>同じ所から3か月続けて出ているものが、まだ見つからない。</p>
      )}
      {gone.length > 0 && (
        <Card title="止まったもの">
          {gone.map((f, i) => (
            <FixedRow key={f.key} f={f} first={i === 0} onRow={onRow} />
          ))}
        </Card>
      )}
      {yearly.length > 0 && (
        <Card title="年に1回くらいのもの">
          <MoneyRows rows={yearly.map((y) => y.row)} onPick={onRow} note={(r) => `${r.date.slice(0, 4)}年の分。その前の年も同じころ`} />
        </Card>
      )}
      <p style={hintStyle}>同じ名前の明細から自動で集めている。足りないものは、明細を押して「毎月決まって出るお金」を選ぶと入る。</p>
    </>
  );
};

export default FixedPage;
