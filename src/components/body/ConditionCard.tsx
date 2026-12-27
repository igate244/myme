// src/components/body/ConditionCard.tsx — からだの「今日」：コンディションの点の内訳（輪）
import React from "react";
import { conditionNote, type Condition, type ConditionKey } from "../../domain/condition";
import { cardStyle, LINE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Ring, RingRows, ringBox, type RingLook } from "./ScoreRing";

/** 睡眠の点の輪と同じ色の並び */
export const CONDITION_LOOK: RingLook<ConditionKey> = {
  mood: { color: "#d9a088", mark: "体" },
  sleep: { color: "#e6c79c", mark: "眠" },
  phone: { color: "#7fbf9a", mark: "ス" },
};

/** condition が無いのは、体調を付けていない日 */
export const ConditionCard: React.FC<{ condition?: Condition }> = ({ condition }) => {
  const note = condition ? conditionNote(condition) : null;
  return (
    <div style={{ ...cardStyle, marginBottom: 0, padding: "16px 18px 18px" }}>
      <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>コンディション</div>
      {!condition ? (
        <div style={{ marginTop: 6, fontSize: "0.78rem", lineHeight: 1.6, color: TEXT_MUTED }}>体調を付けると、睡眠とスマホを合わせた点が出る</div>
      ) : (
        <>
          <div style={ringBox}>
            <Ring total={condition.total} items={condition.items} look={CONDITION_LOOK} />
            <RingRows items={condition.items.map((i) => ({ ...i, note: i.note.split("　").map((x) => <span key={x} style={{ display: "inline-block", marginRight: 8 }}>{x}</span>) }))} look={CONDITION_LOOK} />
          </div>
          {note && (
            <div style={{ marginTop: 14, paddingTop: 10, borderTop: `1px solid ${LINE}`, fontSize: "0.74rem", lineHeight: 1.6, color: TEXT_SUB }}>
              {note.text}
              {note.sum && <div style={{ marginTop: 2, fontSize: "0.92rem", color: TEXT_MAIN }}>{note.sum}</div>}
            </div>
          )}
        </>
      )}
    </div>
  );
};
