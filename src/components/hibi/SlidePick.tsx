// src/components/hibi/SlidePick.tsx — 段を1つ選ぶスライダー（体調・一日）。押しても、つまみをすべらせても選べる
//
// まだ選んでいない間は、つまみを出さない（真ん中に置くと、付けたように見える）。選んだ所をもう一度押すと消える。
// すべらせるのは、つまみをつかんだときだけ。ほかの所から始めた横の動きは、日記の「前の日・次の日」に渡す。縦に動かしたら画面が送られて、選んだものは変わらない。
import React, { useRef, useState } from "react";
import { ACCENT, choice, LINE_2, LIT_TEXT, NUM, pickedGold, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

/** これだけ横に動いたら、押したのでなく、すべらせている（px） */
const START = 6;

type Props = { name: string; items: { value: number; text: string }[]; picked: number | undefined; onPick: (v: number | null) => void; look?: "groove" | "line" };

const SlidePick: React.FC<Props> = ({ name, items, picked, onPick, look = "groove" }) => {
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
  const line = look === "line";
  return (
    <div role="group" aria-label={name} style={{ flex: `${n} 1 0`, minWidth: 0 }}>
      <div aria-hidden style={{ fontSize: "0.7rem", lineHeight: 1.2, color: TEXT_MUTED }}>{name}</div>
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
        style={{ position: "relative", height: 46, touchAction: "pan-y", userSelect: "none" }}
      >
        {line ? (
          <span aria-hidden style={{ position: "absolute", left: `${50 / n}%`, right: `${50 / n}%`, top: 14, height: 2, borderRadius: 9, background: LINE_2 }} />
        ) : (
          <span aria-hidden style={{ position: "absolute", left: 0, right: 0, top: 6, height: 34, borderRadius: 99, boxSizing: "border-box", ...choice }} />
        )}
        {pos >= 0 &&
          (line ? (
            <span aria-hidden style={{ position: "absolute", left: `${((pos + 0.5) / n) * 100}%`, top: 5, width: 20, height: 20, marginLeft: -10, borderRadius: 99, background: ACCENT, boxShadow: "0 1px 6px rgba(0,0,0,0.5)", ...moving }} />
          ) : (
            <span aria-hidden style={{ position: "absolute", left: `calc(${(pos / n) * 100}% + 3px)`, top: 9, width: `calc(${100 / n}% - 6px)`, height: 28, borderRadius: 99, ...pickedGold, boxShadow: "0 1px 6px rgba(0,0,0,0.35)", ...moving }} />
          ))}
        <div style={{ position: "absolute", inset: 0, display: "flex" }}>
          {items.map((x, i) => {
            const on = pos >= 0 && near === i;
            return (
              <button key={x.value} type="button" aria-pressed={at === i} aria-label={`${name} ${x.text}`} onClick={() => !slid.current && onPick(at === i ? null : x.value)} style={{ position: "relative", flex: "1 1 0", minWidth: 0, padding: 0, background: "transparent", border: "none", WebkitTapHighlightColor: "transparent", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: line ? "flex-end" : "center", color: on ? (line ? ACCENT : LIT_TEXT) : line ? TEXT_MUTED : TEXT_SUB, fontSize: line ? "min(0.78rem, 4vw)" : "min(0.92rem, 4.4vw)", lineHeight: 1, ...NUM, fontWeight: on ? 600 : 400 }}>
                {line && !on && <span aria-hidden style={{ position: "absolute", top: 12, width: 6, height: 6, borderRadius: 99, background: TEXT_MUTED, opacity: 0.7 }} />}
                <span style={{ paddingBottom: line ? 3 : 0 }}>{x.text}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default SlidePick;
