// src/components/home/BalanceCard.tsx — ホームの残高。金額と1年の線（2026-12-26 本人「金額も出しちゃっていい」。前は押したときだけ金額を出していた）。押すと「資産」のタブへ
import React, { useMemo } from "react";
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
  const bank = useMemo(() => bankBook(rows.data ?? [], anchors.data ?? NO_ANCHORS).total, [rows.data, anchors.data]);
  const all = useMemo(() => series(balance.data ?? NO_BALANCE, null), [balance.data]);
  if (rows.loading || anchors.loading || balance.loading) return <section aria-hidden="true" style={{ ...homeCard, height: 88 }} />;

  const list = bank.length > 1 ? bank : all;
  const now = list.at(-1);
  if (!now || list.length < 2) {
    // まだ線が出せない：入れる場所への1行だけ
    return (
      <button type="button" onClick={() => onOpen("money")} style={homeRow}>
        <strong style={{ fontSize: "0.92rem", whiteSpace: "nowrap" }}>資産</strong>
        <span style={{ flex: 1, minWidth: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>{(rows.data ?? []).length > 0 ? "口座の残高を1回入れると、線が出る" : "マネフォの明細から、残高の線が出る"}</span>
        <Chevron />
      </button>
    );
  }
  const diff = changeSince(list, 12);
  return (
    <button type="button" onClick={() => onOpen("money")} style={{ ...homeCard, display: "flex", alignItems: "center", gap: 10, padding: "11px 15px" }}>
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
        <span style={{ fontSize: "0.74rem", color: TEXT_SUB }}>
          {list === bank ? "銀行の残高" : "株なども入れた残高"}
          <span style={{ color: TEXT_MUTED, marginLeft: 8, whiteSpace: "nowrap" }}>{md(now.date)}まで</span>
        </span>
        <Yen value={now.value} size="1.4rem" />
        {diff && <span style={{ fontSize: "0.74rem", color: TEXT_SUB, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>1年前より {signedYen(diff.diff)}</span>}
      </span>
      <TinyCurve list={list} />
    </button>
  );
};

export default BalanceCard;
