// src/components/hibi/DayRow.tsx — 日記のカードの中のいちばん下：体調（良・並・悪）と一日（1〜4）を選ぶだけの1行（SlidePick.tsx）
//
// 2026-12-27 本人「3つの丸にして、今日の一日と合わせて1行にして入力に特化させよう、点数と睡眠時間は不要」「見た目は日記の中に混ぜてしまおう」
// 「3段階の方は体調の方で、4段階の方は一日の総評、それが分かるよう書いてしまえばいい、短くね」。
// その下は、自分で名前を付けるスイッチ（domain/switches.ts。使っている枠だけ、横に最大4つ）。名前はスイッチの中（2026-12-28 本人「4行使ってる、これ2行にできん？」→ 絵を見て「案1で公開」。前は上に小さく出していた）。
// 枠を付けず、点も時間も出さない。日記の文には書き込まない。もう一度押すと消える。付けなくても何も言わない。
import React from "react";
import { NO_DAYS, NO_MIDDLE } from "../../domain/dayRating";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { isOn, NO_SWITCHES, setDay, themesOn } from "../../domain/switches";
import { useRatings } from "../../hooks/useBodyDays";
import { dayMiddleQ, dayRatingsQ, daySwitchesQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import DaySliders from "./SlidePick";
import { choice, errorTextStyle, LIT_TEXT, pickedGold, TEXT_SUB } from "../uiStyles";

/** オフのトグルのつまみ。名前より前に出ない暗さ */
const KNOB = "#857c70";
/** スイッチの中の名前。長ければ2行まで（6〜7文字くらい）で、入らない分は「…」 */
const label: React.CSSProperties = { flex: 1, minWidth: 0, textAlign: "center", overflow: "hidden", display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, wordBreak: "break-all", fontSize: "0.66rem", lineHeight: 1.2 };
const FAILED = "保存できなかった。電波の良いところでもう一度押してみて";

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
      <DaySliders
        mood={moods.ratings[date]}
        day={days[date]}
        middle={middle}
        onMood={(v) => void run(() => moods.changeRating(date, v), FAILED)}
        onDay={(v) => void run(() => store.saveDayRating(date, v), FAILED)}
      />
      {themes.length > 0 && (
        <div role="group" aria-label="スイッチ" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(max(3.5rem, calc((100% - 21px) / 4)), 1fr))", columnGap: 7 }}>
          {themes.map((t) => {
            const on = isOn(switches, date, t.id);
            return (
              <button key={t.id} type="button" role="switch" aria-checked={on} aria-label={t.name} onClick={() => void run(() => store.changeSwitches((s) => setDay(s, date, t.id, !on)), FAILED)} style={{ minWidth: 0, height: 46, padding: "6px 0", background: "transparent", border: "none", WebkitTapHighlightColor: "transparent" }}>
                <span style={{ position: "relative", display: "flex", alignItems: "center", height: 34, boxSizing: "border-box", borderRadius: 99, ...choice, ...(on ? pickedGold : {}), padding: on ? "0 23px 0 9px" : "0 9px 0 23px", transition: "background 0.18s" }}>
                  <span style={{ position: "absolute", top: 9, left: on ? "calc(100% - 20px)" : 6, width: 14, height: 14, borderRadius: 99, background: on ? LIT_TEXT : KNOB, transition: "left 0.18s" }} />
                  <span style={{ ...label, color: on ? LIT_TEXT : TEXT_SUB, fontWeight: on ? 600 : 400 }}>{t.name}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {error && <div role="alert" style={{ ...errorTextStyle, margin: "4px 0 0" }}>{error}</div>}
    </div>
  );
};

export default DayRow;
