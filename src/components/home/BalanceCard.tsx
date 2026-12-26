// src/components/home/BalanceCard.tsx — ホームの残高の線。ふだんは線だけで、押したときだけ金額を出す（人の前で開くことがあるため）
// もう一度押す・ホームを離れる・アプリを裏に回すと、線だけに戻る。
import React, { useEffect, useMemo, useState } from "react";
import { changeSince, NO_BALANCE, series } from "../../domain/moneyBalance";
import { bankBook, NO_ANCHORS } from "../../domain/moneyBank";
import type { OpenFn } from "../../navigation";
import { moneyBalanceQ, moneyBanksQ, moneyQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { TinyCurve } from "../money/BalanceCurve";
import { md, signedYen, Yen } from "../money/common";
import { TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Chevron, homeCard, homeRow } from "./parts";

const BalanceCard: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const rows = useLive(moneyQ);
  const anchors = useLive(moneyBanksQ);
  const balance = useLive(moneyBalanceQ);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const hide = (): void => {
      if (document.visibilityState === "hidden") setOpen(false);
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  const bank = useMemo(() => bankBook(rows.data ?? [], anchors.data ?? NO_ANCHORS).total, [rows.data, anchors.data]);
  const all = useMemo(() => series(balance.data ?? NO_BALANCE, null), [balance.data]);
  if (rows.loading || anchors.loading || balance.loading) return <section aria-hidden="true" style={{ ...homeCard, height: 108 }} />;

  const list = bank.length > 1 ? bank : all;
  const now = list.at(-1);
  if (!now || list.length < 2) {
    // まだ線が出せない：入れる場所への1行だけ
    return (
      <button type="button" onClick={() => onOpen("money")} style={homeRow}>
        <strong style={{ fontSize: "0.92rem", whiteSpace: "nowrap" }}>お金</strong>
        <span style={{ flex: 1, minWidth: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>{(rows.data ?? []).length > 0 ? "口座の残高を1回入れると、線が出る" : "マネフォの明細から、残高の線が出る"}</span>
        <Chevron />
      </button>
    );
  }
  const diff = changeSince(list, 12);
  return (
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} style={homeCard}>
      <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: "0.92rem" }}>{list === bank ? "銀行の残高" : "株なども入れた残高"}</strong>
        <span style={{ fontSize: "0.76rem", color: TEXT_MUTED }}>{open ? `${md(now.date)}まで` : "押すと金額"}</span>
      </span>
      {open && (
        <span style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: "0 8px" }}>
          <Yen value={now.value} size="1.35rem" />
          {diff && <span style={{ fontSize: "0.78rem", color: TEXT_SUB, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>1年前より {signedYen(diff.diff)}</span>}
        </span>
      )}
      <TinyCurve list={list} />
    </button>
  );
};

export default BalanceCard;
