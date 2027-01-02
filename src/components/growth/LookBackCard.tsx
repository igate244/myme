// src/components/growth/LookBackCard.tsx — 「○年前のきょう」。前の同じころの記録を、タイムラインの上に1つだけ（2027-01-02 本人の選び）
//
// 出すものが無い日は、何も出さない。閉じるボタンは無い（次の日には変わる）。
import React from "react";
import { isMovie, kindsLabel, kindsOf, logText, workNendo } from "../../domain/growth";
import { lookBackLabel, type LookBack } from "../../domain/lookBack";
import WorkThumb from "./WorkThumb";
import { Dots } from "./Kids";
import { ageText, kidsIn, whoText, type GrowthChild } from "./growthParts";
import { ACCENT, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, glass } from "../uiStyles";

const clamp = (n: number): React.CSSProperties => ({ display: "-webkit-box", WebkitLineClamp: n, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" });

const LookBackCard: React.FC<{ item: LookBack; children: GrowthChild[]; onOpen: () => void }> = ({ item, children, onOpen }) => {
  const w = item.work;
  const kids = kidsIn(children, w);
  const p = w.photos[0];
  const title = w.log ? logText(w.log).title : w.note;
  return (
    <button type="button" aria-label={`${lookBackLabel(item)}の記録を見る`} onClick={onOpen} style={{ ...glass, borderRadius: 18, display: "flex", alignItems: "stretch", width: "100%", padding: 0, marginBottom: 14, overflow: "hidden", textAlign: "left", color: "inherit", background: "linear-gradient(168deg, rgba(64,55,43,0.82) 0%, rgba(38,34,29,0.84) 100%)" }}>
      {p && (
        <span style={{ display: "block", width: "31%", maxWidth: 150, minHeight: "5.4rem", flexShrink: 0 }}>
          <WorkThumb photo={p.ref} movie={isMovie(p)} />
        </span>
      )}
      <span style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 3, minWidth: 0, flex: 1, padding: "11px 14px 12px" }}>
        <span style={{ fontSize: "0.8rem", fontWeight: 600, color: ACCENT }}>{lookBackLabel(item)}</span>
        {title ? <span style={{ fontSize: "0.98rem", fontWeight: 600, lineHeight: 1.5, color: TEXT_MAIN, ...clamp(2) }}>{title}</span> : <span style={{ fontSize: "0.9rem", color: TEXT_SUB }}>{kindsLabel(w.log ? w.log.tags : kindsOf(w))}</span>}
        <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: "0.78rem", color: TEXT_MUTED, minWidth: 0 }}>
          <Dots kids={kids} size={8} />
          <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{kids.length > 1 ? whoText(kids, w, workNendo(w)) : `${kids[0].name} ${ageText(kids[0], w, workNendo(w))}`}</span>
        </span>
      </span>
    </button>
  );
};

/** 開いた記録の下に：ほかの年にもあれば、次の1つへ */
export const LookBackNext: React.FC<{ list: LookBack[]; id: string; onMove: (id: string) => void }> = ({ list, id, onMove }) => {
  const at = list.findIndex((b) => b.work.id === id);
  const next = list[at + 1];
  if (at < 0 || !next) return null;
  return (
    <button type="button" onClick={() => onMove(next.work.id)} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, width: "100%", minHeight: 48, marginTop: 20, padding: "10px 0", background: "none", border: "none", borderTop: "1px solid rgba(255,244,224,0.10)", color: ACCENT, fontSize: "0.9rem", fontWeight: 600, textAlign: "left" }}>
      <span>{next.years === list[at].years ? "この時の 記録が まだ あるよ" : `${lookBackLabel(next)}も あるよ`}</span>
      <span style={{ flexShrink: 0 }}>見る ›</span>
    </button>
  );
};

export default LookBackCard;
