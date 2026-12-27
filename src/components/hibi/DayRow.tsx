// src/components/hibi/DayRow.tsx — 日記のカードの中のいちばん下：体調（良・並・悪）と一日（1〜4）を押すだけの1行
//
// 2026-12-27 本人「3つの丸にして、今日の一日と合わせて1行にして入力に特化させよう、点数と睡眠時間は不要」「見た目は日記の中に混ぜてしまおう」
// 「3段階の方は体調の方で、4段階の方は一日の総評、それが分かるよう書いてしまえばいい、短くね」。
// その下は、自分で名前を付けるスイッチ（domain/switches.ts。使っている枠だけ、横に最大4つ）。名前はスイッチの上に小さく出す。
// 枠を付けず、点も時間も出さない。日記の文には書き込まない。もう一度押すと消える。付けなくても何も言わない。
import React from "react";
import { RATING_LABELS } from "../../domain/body";
import { DAY_LEVELS, NO_DAYS, NO_MIDDLE } from "../../domain/dayRating";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { isOn, NO_SWITCHES, setDay, themesOn } from "../../domain/switches";
import { useRatings } from "../../hooks/useBodyDays";
import { dayMiddleQ, dayRatingsQ, daySwitchesQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { choice, errorTextStyle, LIT_TEXT, NUM, pickedGold, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

const FAILED = "保存できなかった。電波の良いところでもう一度押してみて";

/** 丸は細い画面でも7つ並ぶ大きさまで縮む。押せる広さは丸より大きい */
const Dots: React.FC<{ name: string; items: { value: number; text: string }[]; picked: number | undefined; onPick: (v: number | null) => void }> = ({ name, items, picked, onPick }) => (
  <div role="group" aria-label={name} style={{ flex: `${items.length} 1 0`, minWidth: 0 }}>
    <div aria-hidden style={{ fontSize: "0.7rem", lineHeight: 1.2, color: TEXT_MUTED }}>{name}</div>
    <div style={{ display: "flex" }}>
      {items.map((x) => {
        const on = picked === x.value;
        return (
          <button key={x.value} type="button" aria-pressed={on} aria-label={`${name} ${x.text}`} onClick={() => onPick(on ? null : x.value)} style={{ flex: "1 1 0", minWidth: 0, height: 46, padding: 0, display: "flex", alignItems: "center", background: "transparent", border: "none", WebkitTapHighlightColor: "transparent" }}>
            <span style={{ width: "min(36px, 100% - 4px)", aspectRatio: "1", boxSizing: "border-box", borderRadius: 99, display: "grid", placeItems: "center", ...choice, color: TEXT_SUB, ...(on ? pickedGold : {}), fontSize: "min(0.92rem, 4.4vw)", lineHeight: 1, ...NUM, fontWeight: on ? 600 : 400 }}>{x.text}</span>
          </button>
        );
      })}
    </div>
  </div>
);

const MOODS = [3, 2, 1].map((value) => ({ value, text: RATING_LABELS[value] }));
const LEVELS = DAY_LEVELS.map((value) => ({ value, text: String(value) }));

const DayRow: React.FC<{ date: string; moods: ReturnType<typeof useRatings>; style?: React.CSSProperties }> = ({ date, moods, style }) => {
  const store = useLifeStore();
  const { error, run } = useSaving();
  const days = useLiveOr(dayRatingsQ, NO_DAYS);
  const middle = useLiveOr(dayMiddleQ, NO_MIDDLE).includes(date);
  const switches = useLiveOr(daySwitchesQ, NO_SWITCHES);
  const themes = themesOn(switches, date);
  return (
    // 日記のカードは2回たたくと書く画面が開くので、ここを押した分は伝えない
    <div onClick={(e) => e.stopPropagation()} style={style}>
      <div style={{ display: "flex", gap: 14 }}>
        <Dots name="体調" items={MOODS} picked={moods.ratings[date]} onPick={(v) => void run(() => moods.changeRating(date, v), FAILED)} />
        <Dots name="一日" items={LEVELS} picked={days[date]} onPick={(v) => void run(() => store.saveDayRating(date, v), FAILED)} />
      </div>
      {themes.length > 0 && (
        <div role="group" aria-label="スイッチ" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8, marginTop: 4 }}>
          {themes.map((t) => {
            const on = isOn(switches, date, t.id);
            return (
              <button key={t.id} type="button" role="switch" aria-checked={on} aria-label={t.name} onClick={() => void run(() => store.changeSwitches((s) => setDay(s, date, t.id, !on)), FAILED)} style={{ minWidth: 0, minHeight: 52, padding: "4px 0 6px", textAlign: "left", background: "transparent", border: "none", WebkitTapHighlightColor: "transparent" }}>
                <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "0.7rem", lineHeight: 1.3, color: on ? TEXT_SUB : TEXT_MUTED }}>{t.name}</span>
                <span style={{ display: "block", position: "relative", width: 44, height: 26, marginTop: 5, boxSizing: "border-box", borderRadius: 99, ...choice, ...(on ? pickedGold : {}), transition: "background 0.18s" }}>
                  <span style={{ position: "absolute", top: 2, left: on ? 20 : 2, width: 20, height: 20, borderRadius: 99, background: on ? LIT_TEXT : TEXT_MUTED, transition: "left 0.18s" }} />
                </span>
              </button>
            );
          })}
        </div>
      )}
      {middle && <div style={{ fontSize: "0.7rem", color: TEXT_MUTED, textAlign: "right" }}>一日は、前の付け方で 3 / 5</div>}
      {error && <div role="alert" style={{ ...errorTextStyle, margin: "4px 0 0" }}>{error}</div>}
    </div>
  );
};

export default DayRow;
