// src/components/body/ConditionCard.tsx — からだの「今日」：コンディションの点の内訳（輪）と、数えないアプリの選び方
import React, { useState } from "react";
import { appChoices, conditionNote, type Condition, type ConditionKey, type PhoneSkip } from "../../domain/condition";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { PhoneMap } from "../../domain/phone";
import { useSaving } from "../../store/useSaving";
import { cardStyle, errorTextStyle, LINE, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, LIT_TEXT } from "../uiStyles";
import { ACCENT_BODY } from "./charts";
import { Ring, RingRows, ringBox, type RingLook } from "./ScoreRing";

/** 睡眠の点の輪と同じ色の並び */
export const CONDITION_LOOK: RingLook<ConditionKey> = {
  mood: { color: "#d9a088", mark: "体" },
  sleep: { color: "#e6c79c", mark: "眠" },
  phone: { color: "#7fbf9a", mark: "ス" },
};

/** 選ぶとすぐ点に入る（前の日の点も計算し直す） */
const SkipApps: React.FC<{ phone: PhoneMap; skip: PhoneSkip }> = ({ phone, skip }) => {
  const store = useLifeStore();
  const [open, setOpen] = useState(false);
  const { error, run } = useSaving();
  const choices = appChoices(phone, skip);
  if (choices.length === 0) return null;
  return (
    <div style={{ marginTop: 14, borderRadius: 14, background: SURFACE_2 }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} style={{ width: "100%", minHeight: 44, display: "flex", alignItems: "center", gap: 12, padding: "5px 12px", background: "transparent", border: "none", fontSize: "0.8rem", color: TEXT_SUB, fontFamily: "inherit", textAlign: "left" }}>
        <span style={{ flexShrink: 0 }}>数えないアプリ</span>
        <span style={{ flex: 1, minWidth: 0, textAlign: "right", color: skip.apps.length ? TEXT_MAIN : TEXT_MUTED, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{skip.apps.length ? skip.apps.join("、") : "なし"}</span>
        <span aria-hidden style={{ flexShrink: 0, color: TEXT_MUTED, transform: open ? "rotate(90deg)" : undefined }}>›</span>
      </button>
      {open && (
        <div role="group" aria-label="数えないアプリを選ぶ" style={{ padding: "2px 12px 10px" }}>
          <div style={{ fontSize: "0.72rem", lineHeight: 1.6, color: TEXT_MUTED, paddingBottom: 4 }}>選んだアプリの分は、スマホの点の計算から引く。使用時間の表示はそのまま</div>
          {choices.map((name) => {
            const on = skip.apps.includes(name);
            return (
              <button key={name} type="button" role="checkbox" aria-checked={on} onClick={() => void run(() => store.setPhoneSkip(name, !on), "保存できなかった。もう一度押してみて")} style={{ width: "100%", minHeight: 42, display: "flex", alignItems: "center", gap: 10, padding: "4px 0", background: "transparent", border: "none", borderTop: `1px solid ${LINE}`, fontSize: "0.84rem", color: on ? TEXT_MAIN : TEXT_SUB, fontFamily: "inherit", textAlign: "left" }}>
                <span aria-hidden style={{ width: 20, height: 20, boxSizing: "border-box", flexShrink: 0, borderRadius: 6, display: "grid", placeItems: "center", fontSize: 13, lineHeight: 1, fontWeight: 700, color: LIT_TEXT, background: on ? ACCENT_BODY : "transparent", border: `1.5px solid ${on ? ACCENT_BODY : TEXT_MUTED}` }}>{on ? "✓" : ""}</span>
                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
              </button>
            );
          })}
        </div>
      )}
      {error && <div role="alert" style={{ ...errorTextStyle, margin: "0 12px 8px" }}>{error}</div>}
    </div>
  );
};

/** condition が無いのは、体調を付けていない日 */
export const ConditionCard: React.FC<{ condition?: Condition; phone: PhoneMap; skip: PhoneSkip }> = ({ condition, phone, skip }) => {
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
          <SkipApps phone={phone} skip={skip} />
        </>
      )}
    </div>
  );
};
