// src/components/money/BankSheet.tsx — 銀行口座の残高を入れる・入れ直す（計算は domain/moneyBank.ts）
import React, { useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { toAmount, yen } from "../../domain/money";
import { dropAnchor, setAnchor, type Anchor, type BankAccount } from "../../domain/moneyBank";
import type { Spot } from "../../domain/moneyBalance";
import { useBackClose } from "../../hooks/useBackClose";
import { useSaving } from "../../store/useSaving";
import { errorTextStyle, inputStyle, LINE, modalContentStyle, modalOverlayStyle, primaryButtonStyle, secondaryButtonStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { hintStyle, textButton } from "./common";

const day = (d: string): string => d.replaceAll("-", "/");

const BankSheet: React.FC<{ account: BankAccount; anchors: Anchor[]; spots: Spot[]; today: string; onClose: () => void }> = ({ account, anchors, spots, today, onClose }) => {
  const store = useLifeStore();
  const { saving, error, run } = useSaving();
  const [date, setDate] = useState(today);
  const [text, setText] = useState("");
  useBackClose(true, onClose);
  const amount = toAmount(text.normalize("NFKC"));
  const ok = amount !== null && date >= account.first && date <= today;
  // 今の計算とのちがい（入れ直すとき）。最後の日より先は、最後の残高のまま
  const calc = spots.length === 0 || date < spots[0].date ? null : (spots.find((s) => s.date === date) ?? spots[spots.length - 1]).value;
  const save = (): void => {
    if (!ok || amount === null) return;
    void run(async () => {
      await store.changeMoneyBanks((all) => setAnchor(all, account.bank, { date, balance: amount }));
      onClose();
    });
  };
  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} role="dialog" aria-label={`${account.bank}の残高`} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: "1rem", fontWeight: 700, color: TEXT_MAIN, overflowWrap: "anywhere" }}>{account.bank}</div>
        <p style={{ margin: "4px 0 14px", fontSize: "0.84rem", color: TEXT_SUB, lineHeight: 1.7 }}>銀行のアプリや通帳に出ている残高を入れる。そこから明細を足し引きして、ほかの日の残高を出す。</p>
        <label style={{ display: "block", fontSize: "0.8rem", color: TEXT_MUTED, marginBottom: 12 }}>
          残高（円）
          <input type="text" inputMode="numeric" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} placeholder="123,456" style={{ ...inputStyle, marginTop: 4, fontSize: "1.2rem" }} />
        </label>
        <label style={{ display: "block", fontSize: "0.8rem", color: TEXT_MUTED, marginBottom: 6 }}>
          いつの残高
          <input type="date" value={date} min={account.first} max={today} onChange={(e) => setDate(e.target.value)} style={{ ...inputStyle, marginTop: 4 }} />
        </label>
        <p style={{ ...hintStyle, minHeight: "1.4em" }}>
          {calc !== null && amount !== null
            ? calc === amount
              ? "明細からの計算とぴったり同じ。"
              : `明細からの計算は ${yen(calc)}円で、${yen(Math.abs(amount - calc))}円ちがう。この日からは入れた残高に合わせる。`
            : `取り込んである明細は ${day(account.last)} の分まで。`}
        </p>
        {error && <p style={errorTextStyle}>{error}</p>}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
          <button type="button" disabled={!ok || saving} onClick={save} style={{ ...primaryButtonStyle, opacity: ok && !saving ? 1 : 0.5 }}>
            この残高に合わせる
          </button>
          <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, border: "none", color: TEXT_MUTED }}>
            閉じる
          </button>
        </div>
        {anchors.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>前に入れた残高</div>
            {[...anchors].reverse().map((a) => (
              <div key={a.date} style={{ display: "flex", gap: 10, alignItems: "baseline", borderTop: `1px solid ${LINE}`, fontSize: "0.86rem", color: TEXT_SUB, fontVariantNumeric: "tabular-nums" }}>
                <span style={{ flex: 1 }}>{day(a.date)}</span>
                <span>{yen(a.balance)}円</span>
                <button type="button" disabled={saving} aria-label={`${day(a.date)}の残高を消す`} onClick={() => void run(() => store.changeMoneyBanks((all) => dropAnchor(all, account.bank, a.date)))} style={{ ...textButton, padding: "9px 0 9px 10px" }}>
                  消す
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default BankSheet;
