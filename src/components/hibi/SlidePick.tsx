// src/components/hibi/SlidePick.tsx — 体調（良・並・悪）と一日（1〜4）を選ぶスライダー。日記・ホーム・からだの「今日」で同じ
//
// 溝の中を金のつまみがすべる。押しても、つまみをすべらせても選べる（2026-12-27 本人「丸の選択よりスライダー系の方がスタイリッシュじゃないか」→ 絵を見て「滑るで」）。
// まだ選んでいない間は、つまみを出さない（真ん中に置くと、付けたように見える）。選んだ所をもう一度押すと消える。
// すべらせるのは、つまみをつかんだときだけ。ほかの所から始めた横の動きは、日記の「前の日・次の日」に渡す。縦に動かしたら画面が送られて、選んだものは変わらない。
import React, { useRef, useState } from "react";
import { RATING_LABELS } from "../../domain/body";
import { DAY_LEVELS } from "../../domain/dayRating";
import { choice, LIT_TEXT, NUM, pickedGold, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

/** これだけ横に動いたら、押したのでなく、すべらせている（px） */
const START = 6;

/** 1つ分の幅は、これより狭くしない（px）。入らない時（せまい画面で文字を大きくした時）は、一日が次の行に下りる */
const CELL = 24;

type Props = { name: string; items: { value: number; text: string }[]; picked: number | undefined; onPick: (v: number | null) => void };

const SlidePick: React.FC<Props> = ({ name, items, picked, onPick }) => {
  const box = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number; from: number } | null>(null);
  /** すべらせた直後の「押した」は数えない（選んだ所が消えてしまう） */
  const slid = useRef(false);
  const [drag, setDrag] = useState<number | null>(null); // つまみの位置（段の番号、小数）
  const n = items.length;
  const at = items.findIndex((x) => x.value === picked);
  const pos = drag ?? at;
  const near = Math.round(pos);
  const where = (e: React.PointerEvent): number => {
    const w = (box.current?.clientWidth ?? 1) / n;
    const g = grab.current;
    return g ? Math.min(n - 1, Math.max(0, g.from + (e.clientX - g.x) / w)) : at;
  };
  const end = (e: React.PointerEvent, keep: boolean): void => {
    if (drag !== null && keep) {
      const to = items[Math.round(where(e))].value;
      if (to !== picked) onPick(to);
    }
    grab.current = null;
    setDrag(null);
  };
  const moving = { transition: drag === null ? "left 0.2s ease-out" : "none" };
  return (
    <div role="group" aria-label={name} style={{ flex: `${n} 1 calc(1.4rem + ${8 + n * CELL}px)`, minWidth: 0, display: "flex", alignItems: "center", gap: 8 }}>
      <div aria-hidden style={{ flexShrink: 0, fontSize: "0.7rem", lineHeight: 1.2, color: TEXT_MUTED }}>{name}</div>
      <div
        ref={box}
        onPointerDown={(e) => {
          slid.current = false;
          const w = box.current?.getBoundingClientRect();
          if (at >= 0 && w && Math.floor(((e.clientX - w.left) / w.width) * n) === at) grab.current = { x: e.clientX, y: e.clientY, from: at };
        }}
        onPointerMove={(e) => {
          const g = grab.current;
          if (!g) return;
          if (drag === null) {
            const [dx, dy] = [Math.abs(e.clientX - g.x), Math.abs(e.clientY - g.y)];
            if (dx < START || dx <= dy) return;
            slid.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          setDrag(where(e));
        }}
        onPointerUp={(e) => end(e, true)}
        onPointerCancel={(e) => end(e, false)}
        onTouchEnd={(e) => slid.current && e.stopPropagation()} // すべらせた分で、日付が動かないように
        style={{ position: "relative", flex: 1, minWidth: 0, height: 46, touchAction: "pan-y", userSelect: "none" }}
      >
        <span aria-hidden style={{ position: "absolute", left: 0, right: 0, top: 6, height: 34, borderRadius: 99, boxSizing: "border-box", ...choice }} />
        {pos >= 0 && <span aria-hidden style={{ position: "absolute", left: `calc(${(pos / n) * 100}% + 3px)`, top: 9, width: `calc(${100 / n}% - 6px)`, height: 28, borderRadius: 99, ...pickedGold, boxShadow: "0 1px 6px rgba(0,0,0,0.35)", ...moving }} />}
        <div style={{ position: "absolute", inset: 0, display: "flex" }}>
          {items.map((x, i) => {
            const on = pos >= 0 && near === i;
            return (
              <button key={x.value} type="button" aria-pressed={at === i} aria-label={`${name} ${x.text}`} onClick={() => !slid.current && onPick(at === i ? null : x.value)} style={{ flex: "1 1 0", minWidth: 0, padding: 0, background: "transparent", border: "none", WebkitTapHighlightColor: "transparent", color: on ? LIT_TEXT : TEXT_SUB, fontSize: "min(0.92rem, 4.4vw)", lineHeight: 1, ...NUM, fontWeight: on ? 600 : 400 }}>
                {x.text}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const MOODS = [3, 2, 1].map((value) => ({ value, text: RATING_LABELS[value] }));
const LEVELS = DAY_LEVELS.map((value) => ({ value, text: String(value) }));

/** 体調と一日の1行。middle＝5段階の頃のまん中（3）のまま、押し直していない日 */
const DaySliders: React.FC<{ mood: number | undefined; day: number | undefined; middle: boolean; onMood: (v: number | null) => void; onDay: (v: number | null) => void }> = ({ mood, day, middle, onMood, onDay }) => (
  <>
    <div style={{ display: "flex", flexWrap: "wrap", columnGap: 12 }}>
      <SlidePick name="体調" items={MOODS} picked={mood} onPick={onMood} />
      <SlidePick name="一日" items={LEVELS} picked={day} onPick={onDay} />
    </div>
    {middle && <div style={{ fontSize: "0.7rem", color: TEXT_MUTED, textAlign: "right" }}>一日は、前の付け方で 3 / 5</div>}
  </>
);

export default DaySliders;
