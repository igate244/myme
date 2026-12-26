// src/components/home/BalanceCard.tsx — ホームの残高。金額と1年の線（2026-12-26 本人「金額も出しちゃっていい」。前は押したときだけ金額を出していた）。押すと「資産」のタブへ。知る・遺すと1列に並べる小さい形（夜。1年前との差は「資産」で見る）
import React, { useMemo } from "react";
import { NO_BALANCE, series } from "../../domain/moneyBalance";
import { bankBook, NO_ANCHORS } from "../../domain/moneyBank";
import type { OpenFn } from "../../navigation";
import { moneyBalanceQ, moneyBanksQ, moneyQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { TinyCurve } from "../money/BalanceCurve";
import { md, Yen } from "../money/common";
import { TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Chevron, homeCard } from "./parts";

const BalanceCard: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const rows = useLive(moneyQ);
  const anchors = useLive(moneyBanksQ);
  const balance = useLive(moneyBalanceQ);
  const bank = useMemo(() => bankBook(rows.data ?? [], anchors.data ?? NO_ANCHORS).total, [rows.data, anchors.data]);
  const all = useMemo(() => series(balance.data ?? NO_BALANCE, null), [balance.data]);
  const card: React.CSSProperties = { ...homeCard, borderRadius: 16, minHeight: 62, padding: "8px 8px 8px 14px", display: "flex", alignItems: "center", gap: 6, overflow: "hidden" };
  if (rows.loading || anchors.loading || balance.loading) return <section aria-hidden="true" style={card} />;

  const list = bank.length > 1 ? bank : all;
  const now = list.at(-1);
  if (!now || list.length < 2) {
    // まだ線が出せない：入れる場所への案内だけ
    return (
      <button type="button" onClick={() => onOpen("money")} style={card}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <strong style={{ display: "block", fontSize: "0.88rem" }}>資産</strong>
          <span style={{ display: "block", fontSize: "0.72rem", lineHeight: 1.4, color: TEXT_MUTED }}>{(rows.data ?? []).length > 0 ? "残高を1回入れると、線が出る" : "マネフォの明細から線が出る"}</span>
        </span>
        <Chevron />
      </button>
    );
  }
  return (
    <button type="button" onClick={() => onOpen("money")} style={{ ...card, paddingRight: 10 }}>
      {/* 金額が先。横に入る幅が足りないときは、線のほうが小さくなる */}
      <span style={{ flex: "1 0 auto" }}>
        <span style={{ display: "block", fontSize: "0.72rem", lineHeight: 1.4, color: TEXT_SUB, whiteSpace: "nowrap" }}>
          {list === bank ? "銀行の残高" : "株も入れた残高"}
          <span style={{ color: TEXT_MUTED, marginLeft: 6 }}>{md(now.date)}</span>
        </span>
        <Yen value={now.value} size="1.12rem" />
      </span>
      <span style={{ flex: "0 1 64px", minWidth: 0 }}>
        <TinyCurve list={list} w={64} h={38} />
      </span>
    </button>
  );
};

export default BalanceCard;
