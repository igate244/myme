// src/components/growth/Compare.tsx — くらべる：きょうだいの同じ学年を、横に並べて見る（2027-01-02 本人の選び「おなじ年のころ」）
//
// 年齢でなく学年でそろえるので、日付の分からない作品（「年中のころ」）も入る。写真は切らずに、そのままの形で。
import React, { useEffect, useRef, useState } from "react";
import { isMovie, logText, type Work } from "../../domain/growth";
import { type GradeRow } from "../../domain/lookBack";
import { Count } from "./GrowthFeed";
import WorkThumb from "./WorkThumb";
import { Dots } from "./Kids";
import { childOf, type GrowthChild } from "./growthParts";
import { TEXT_MAIN, TEXT_MUTED, chipStyle, glass } from "../uiStyles";

const STEP = 8;

const Item: React.FC<{ w: Work; name: string; onOpen: () => void }> = ({ w, name, onOpen }) => {
  const p = w.photos[0];
  const title = w.log ? logText(w.log).title : "";
  return (
    <button type="button" aria-label={`${name}の${w.log ? "記録" : "作品"}`} onClick={onOpen} style={{ ...glass, display: "block", width: "100%", minWidth: 0, padding: 0, borderRadius: 12, overflow: "hidden", textAlign: "left", color: TEXT_MAIN, contentVisibility: "auto", containIntrinsicSize: "auto 120px" }}>
      {p && (
        <span style={{ position: "relative", display: "block", width: "100%", aspectRatio: `${Math.min(3, Math.max(1 / 3, p.w / p.h))}` }}>
          <WorkThumb photo={p.ref} movie={isMovie(p)} />
          {w.photos.length > 1 && <Count n={w.photos.length} />}
        </span>
      )}
      {title && <span style={{ display: "-webkit-box", WebkitLineClamp: p ? 2 : 5, WebkitBoxOrient: "vertical", overflow: "hidden", margin: "9px 10px 10px", fontSize: "0.84rem", fontWeight: 600, lineHeight: 1.5, overflowWrap: "anywhere" }}>{title}</span>}
      {!p && !title && <span style={{ display: "block", padding: 12, fontSize: "0.76rem", color: TEXT_MUTED }}>写真がない</span>}
    </button>
  );
};

const Column: React.FC<{ works: Work[]; child: GrowthChild; nendo: number; onOpen: (w: Work, list: Work[]) => void }> = ({ works, child, nendo, onOpen }) => {
  const [seen, setSeen] = useState(STEP);
  return (
    <section aria-label={child.name} style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
      <h2 style={{ margin: "0 0 2px", textAlign: "center", fontSize: "0.92rem", fontWeight: 600, lineHeight: 1.5, minWidth: 0 }}>
        <span style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 7, minWidth: 0 }}>
          <Dots kids={[child]} size={8} />
          <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{child.name}</span>
        </span>
        <span style={{ display: "block", fontSize: "0.72rem", fontWeight: 400, color: TEXT_MUTED }}>{nendo}年度</span>
      </h2>
      {works.slice(0, seen).map((w) => (
        <Item key={w.id} w={w} name={child.name} onOpen={() => onOpen(w, works)} />
      ))}
      {works.length === 0 && <p style={{ margin: "14px 0", textAlign: "center", fontSize: "0.8rem", color: TEXT_MUTED }}>まだないよ</p>}
      {works.length > seen && (
        <button type="button" onClick={() => setSeen((n) => n + STEP * 2)} style={{ background: "none", border: "none", minHeight: 40, fontSize: "0.8rem", color: TEXT_MUTED }}>
          もっと見る
        </button>
      )}
    </section>
  );
};

const Compare: React.FC<{ rows: GradeRow[]; value: string | null; children: GrowthChild[]; onChange: (label: string) => void; /** 押した1点と、前後にめくれる並び（その子のその学年） */ onOpen: (w: Work, list: Work[]) => void }> = ({ rows, value, children, onChange, onOpen }) => {
  const row = rows.find((r) => r.label === value);
  const bar = useRef<HTMLDivElement>(null);
  const picked = useRef<HTMLButtonElement>(null);
  // 学年が多くても、選んでいるものが見えるように
  useEffect(() => {
    const [b, p] = [bar.current, picked.current];
    if (b && p) b.scrollLeft = p.offsetLeft - b.offsetLeft - (b.clientWidth - p.offsetWidth) / 2;
  }, [value]);
  if (!row) return null;
  return (
    <>
      <div ref={bar} role="group" aria-label="学年" data-side-scroll style={{ position: "relative", display: "flex", gap: 6, overflowX: "auto", margin: "0 -16px 14px", padding: "0 16px", scrollbarWidth: "none" }}>
        {rows.map((r) => (
          <button key={r.label} ref={r.label === value ? picked : undefined} type="button" aria-pressed={r.label === value} onClick={() => onChange(r.label)} style={{ ...chipStyle(r.label === value), flexShrink: 0, padding: "7px 14px", fontSize: "0.84rem" }}>
            {r.label}
          </button>
        ))}
      </div>
      <div data-side-scroll style={{ display: "grid", gridTemplateColumns: `repeat(${row.columns.length}, minmax(5.6rem, 1fr))`, gap: row.columns.length > 2 ? 8 : 10, alignItems: "start", overflowX: "auto", scrollbarWidth: "none" }}>
        {row.columns.map((c) => (
          <Column key={`${row.label}-${c.child}`} works={c.works} child={childOf(children, c.child)} nendo={c.nendo} onOpen={onOpen} />
        ))}
      </div>
    </>
  );
};

export default Compare;
