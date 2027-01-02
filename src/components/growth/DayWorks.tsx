// src/components/growth/DayWorks.tsx — 同じ日の作品のまとまりを押したとき、全部を出す
import React from "react";
import type { Work } from "../../domain/growth";
import FullPage from "../FullPage";
import PhotoWall from "./PhotoWall";
import { Dots, KidLine } from "./Kids";
import { ageText, childOf, dateLong, type GrowthChild, type WorksEntry } from "./growthParts";
import { TEXT_MUTED, TEXT_SUB, backButtonStyle, secondaryButtonStyle } from "../uiStyles";

const DayWorks: React.FC<{ entry: WorksEntry; children: GrowthChild[]; onOpen: (w: Work) => void; onEditAll?: () => void; onClose: () => void }> = ({ entry, children, onOpen, onEditAll, onClose }) => {
  const kids = entry.kids.map((id) => childOf(children, id));
  return (
    <FullPage
      label="この日の作品"
      header={
        <>
          <button type="button" aria-label="戻る" onClick={onClose} style={{ ...backButtonStyle, fontSize: "1.4rem", lineHeight: 1 }}>
            ‹
          </button>
          {kids.length === 1 && <Dots kids={kids} />}
          <h1 style={{ flex: 1, margin: 0, minWidth: 0, fontSize: "1rem", fontWeight: 600, overflowWrap: "anywhere" }}>
            {/* 何人かなら、見出しは日付だけにして、名前と年は下に（せまい画面で見出しが何行にもならないように） */}
            {kids.length === 1 ? kids[0].name : entry.date ? dateLong(entry.date) : "日付は分からない"}
            {kids.length === 1 && (
              <span style={{ marginLeft: 8, fontSize: "0.82rem", fontWeight: 400, color: TEXT_SUB }}>
                {ageText(kids[0], entry, entry.nendo)}
                {entry.date && `・${dateLong(entry.date)}`}
              </span>
            )}
          </h1>
          {onEditAll && (
            <button type="button" onClick={onEditAll} style={{ ...secondaryButtonStyle, padding: "7px 12px", fontSize: "0.8rem", whiteSpace: "nowrap", flexShrink: 0 }}>
              まとめて直す
            </button>
          )}
        </>
      }
    >
      {kids.length > 1 && <KidLine kids={kids} w={entry} nendo={entry.nendo} style={{ margin: "0 2px 8px", fontSize: "0.92rem" }} />}
      <p style={{ margin: "0 2px 10px", fontSize: "0.8rem", color: TEXT_MUTED }}>作品 {entry.works.length}点</p>
      <PhotoWall works={entry.works.filter((w) => w.photos.length > 0)} children={children} dots={false} onOpen={onOpen} />
    </FullPage>
  );
};

export default DayWorks;
