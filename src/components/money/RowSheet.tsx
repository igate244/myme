// src/components/money/RowSheet.tsx — 明細を1つ押したとき。中身を全部見せて、分け方を直す・その日の日記へ行く
import React from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { yen, type MoneyRow } from "../../domain/money";
import { PART_LABEL, setPart, type Part, type PartOf } from "../../domain/moneyInsight";
import { useBackClose } from "../../hooks/useBackClose";
import { useSaving } from "../../store/useSaving";
import { chipStyle, errorTextStyle, modalContentStyle, modalOverlayStyle, secondaryButtonStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { hintStyle } from "./common";

const PARTS: Part[] = ["fixed", "usual", "special"];

const RowSheet: React.FC<{ row: MoneyRow; part: PartOf | null; onDiary: () => void; onClose: () => void }> = ({ row, part, onDiary, onClose }) => {
  const store = useLifeStore();
  const { saving, error, run } = useSaving();
  useBackClose(true, onClose);
  const now = part && row.amount < 0 ? part(row) : null;
  const facts = [row.cat + (row.sub ? `・${row.sub}` : ""), row.bank, row.memo].filter(Boolean);
  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} role="dialog" aria-label="明細" onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>{row.date.replaceAll("-", "/")} の記録</div>
        <div style={{ fontSize: "1rem", color: TEXT_MAIN, lineHeight: 1.6, overflowWrap: "anywhere", margin: "2px 0 4px" }}>{row.name}</div>
        <div style={{ fontSize: "1.5rem", fontWeight: 800, color: TEXT_MAIN }}>
          {row.amount > 0 ? "＋" : ""}
          {yen(Math.abs(row.amount))}
          <span style={{ fontSize: "0.85rem", fontWeight: 500, color: TEXT_SUB, marginLeft: 3 }}>円</span>
        </div>
        <div style={{ fontSize: "0.82rem", color: TEXT_SUB, marginBottom: 16, overflowWrap: "anywhere" }}>{facts.join("　")}</div>
        {now && (
          <div style={{ marginBottom: 18 }}>
            <div style={{ fontSize: "0.8rem", color: TEXT_MUTED, marginBottom: 6 }}>分け方</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {PARTS.map((p) => (
                <button key={p} type="button" disabled={saving} aria-pressed={p === now} onClick={() => p !== now && void run(() => store.changeMoneyMarks((m) => setPart(m, row, p)))} style={chipStyle(p === now)}>
                  {PART_LABEL[p]}
                </button>
              ))}
            </div>
            <p style={hintStyle}>「毎月決まって出るお金」は、同じ名前の明細ぜんぶが変わる。ほかの2つは、この1件だけ。</p>
            {error && <p style={errorTextStyle}>{error}</p>}
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <button type="button" onClick={onDiary} style={secondaryButtonStyle}>
            この日の日記へ
          </button>
          <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, border: "none", color: TEXT_MUTED }}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};

export default RowSheet;
