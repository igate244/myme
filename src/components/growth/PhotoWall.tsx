// src/components/growth/PhotoWall.tsx — 作品の写真を、切らずに段ごとに高さをそろえて敷きつめる
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { isMovie, justify, type Work } from "../../domain/growth";
import { Count } from "./GrowthFeed";
import WorkThumb from "./WorkThumb";
import { Dots } from "./Kids";
import { kidsIn, namesOf, type GrowthChild } from "./growthParts";

const GAP = 4;
/** 送っている間に見出しの右に出す、実際の年と月（Nendo.tsx の useStuck が読む） */
const monthOf = (w: Work): string => (w.date ? `${Number(w.date.slice(0, 4))}年${Number(w.date.slice(5, 7))}月` : "日付なし");

const PhotoWall: React.FC<{ works: Work[]; children: GrowthChild[]; /** だれのか、色の点で出す */ dots: boolean; onOpen: (w: Work) => void }> = ({ works, children, dots, onOpen }) => {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = (): void => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const rows = useMemo(() => (width > 0 ? justify(works.map((w) => w.photos[0].w / w.photos[0].h), width, Math.min(150, Math.max(96, width * 0.31)), GAP) : []), [works, width]);
  return (
    <div ref={box} style={{ display: "flex", flexDirection: "column", gap: GAP }}>
      {rows.map((r) => (
        <div key={works[r.tiles[0].index].id} data-when={monthOf(works[r.tiles[0].index])} style={{ display: "flex", gap: GAP, height: r.height, contentVisibility: "auto", containIntrinsicSize: `auto ${r.height}px` }}>
          {r.tiles.map((t) => {
            const w = works[t.index];
            const kids = kidsIn(children, w);
            return (
              <button key={w.id} type="button" aria-label={`${namesOf(kids)}の${w.log ? "記録" : "作品"}`} onClick={() => onOpen(w)} style={{ position: "relative", flex: "none", width: t.width, height: r.height, padding: 0, border: "none", borderRadius: 8, overflow: "hidden", background: "transparent" }}>
                <WorkThumb photo={w.photos[0].ref} movie={isMovie(w.photos[0])} />
                {dots && <Dots kids={kids} ring="rgba(0,0,0,0.45)" style={{ position: "absolute", left: 6, bottom: 6, borderRadius: 999, boxShadow: "0 0 0 2px rgba(0,0,0,0.45)" }} />}
                {w.photos.length > 1 && <Count n={w.photos.length} />}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
};

export default PhotoWall;
