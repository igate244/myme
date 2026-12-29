// src/components/growth/DayWorks.tsx — 同じ日の作品のまとまりを押したとき、全部を出す
import React from "react";
import type { Work } from "../../domain/growth";
import FullPage from "../FullPage";
import PhotoWall from "./PhotoWall";
import { ageText, childOf, dayText, type GrowthChild, type WorksEntry } from "./growthParts";
import { TEXT_MUTED, TEXT_SUB, backButtonStyle, secondaryButtonStyle } from "../uiStyles";

const DayWorks: React.FC<{ entry: WorksEntry; children: GrowthChild[]; onOpen: (w: Work) => void; onEditAll?: () => void; onClose: () => void }> = ({ entry, children, onOpen, onEditAll, onClose }) => {
  const child = childOf(children, entry.childId);
  return (
    <FullPage
      label="この日の作品"
      header={
        <>
          <button type="button" aria-label="戻る" onClick={onClose} style={{ ...backButtonStyle, fontSize: "1.4rem", lineHeight: 1 }}>
            ‹
          </button>
          <span style={{ width: 9, height: 9, borderRadius: 999, background: child.color, flexShrink: 0 }} />
          <h1 style={{ flex: 1, margin: 0, minWidth: 0, fontSize: "1rem", fontWeight: 600, overflowWrap: "anywhere" }}>
            {child.name}
            <span style={{ marginLeft: 8, fontSize: "0.82rem", fontWeight: 400, color: TEXT_SUB }}>
              {ageText(child, entry, entry.nendo)}
              {entry.date && `・${dayText(entry.date)}`}
            </span>
          </h1>
          {onEditAll && (
            <button type="button" onClick={onEditAll} style={{ ...secondaryButtonStyle, padding: "7px 12px", fontSize: "0.8rem", whiteSpace: "nowrap", flexShrink: 0 }}>
              まとめて直す
            </button>
          )}
        </>
      }
    >
      <p style={{ margin: "0 2px 10px", fontSize: "0.8rem", color: TEXT_MUTED }}>作品 {entry.works.length}点</p>
      <PhotoWall works={entry.works.filter((w) => w.photos.length > 0)} children={children} dots={false} onOpen={onOpen} />
    </FullPage>
  );
};

export default DayWorks;
