// src/components/hibi/EntryView.tsx — 検索やAIの答えから選んだ日記を1つだけ大きく見る（2026-12-22）
// 検索の画面は下に残したままにするので、戻ると入れた言葉・しぼり込み・スクロールの位置もそのまま。
import React, { useState } from "react";
import type { DiaryEntry } from "../../domain/models";
import { isVideo } from "../../domain/photos";
import { useBackClose } from "../../hooks/useBackClose";
import PeopleText from "../people/PeopleText";
import DiaryPhoto from "./DiaryPhoto";
import PhotoViewer from "./PhotoViewer";
import { isPending, resolveRef } from "./uploadQueue";
import { BG_COLOR, LINE, LINE_2, SURFACE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, DANGER_COLOR, secondaryButtonStyle } from "../uiStyles";

const WEEK = "日月火水木金土";

const EntryView: React.FC<{ entry: DiaryEntry; backLabel?: string; onClose: () => void; onOpenDay: () => void }> = ({ entry: e, backLabel = "検索", onClose, onOpenDay }) => {
  useBackClose(true, onClose);
  const [photo, setPhoto] = useState<number | null>(null);
  const d = new Date(`${e.date}T00:00:00`);
  const wd = WEEK[d.getDay()];
  const viewable = (e.photos ?? []).filter((p) => !isVideo(resolveRef(p)) && !isPending(resolveRef(p)));
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1050, background: BG_COLOR, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "calc(10px + env(safe-area-inset-top)) 12px 10px", borderBottom: `1px solid ${LINE}` }}>
        <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, border: "none", padding: "8px 6px" }}>
          ‹ {backLabel}
        </button>
        <span style={{ flex: 1, textAlign: "center", color: TEXT_MAIN }}>
          <span style={{ fontSize: "1.1rem", fontWeight: 800 }}>
            {d.getFullYear()}年{d.getMonth() + 1}月{d.getDate()}日
          </span>
          <span style={{ fontSize: "0.85rem", color: wd === "日" ? DANGER_COLOR : TEXT_SUB, marginLeft: 6 }}>（{wd}）</span>
        </span>
        <span style={{ width: 60 }} />
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "14px 14px 32px", maxWidth: 640, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
        <section style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 16, padding: "16px 16px 14px" }}>
          <span style={{ display: "block", fontSize: "1rem", lineHeight: 1.85, color: TEXT_MAIN, overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
            {e.text ? <PeopleText text={e.text} entryId={e.id} /> : <span style={{ color: TEXT_MUTED }}>（文章なし）</span>}
          </span>
          {e.photos && e.photos.length > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
              {e.photos.map((p) => (
                <DiaryPhoto key={p} fileId={p} size={110} onTap={viewable.includes(p) ? () => setPhoto(viewable.indexOf(p)) : undefined} />
              ))}
            </div>
          )}
          {(e.tags.length > 0 || e.place) && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 10, fontSize: "0.72rem", color: TEXT_MUTED }}>
              {e.tags.map((t) => (
                <span key={t} style={{ border: `1px solid ${LINE_2}`, borderRadius: 999, padding: "0 8px" }}>
                  #{t}
                </span>
              ))}
              {e.place && <span>📍 {e.place}</span>}
            </div>
          )}
        </section>
        <button type="button" onClick={onOpenDay} style={{ background: "transparent", border: "none", color: ACCENT, fontSize: "0.82rem", padding: "14px 2px" }}>
          この日を日記の画面で開く ›
        </button>
      </div>
      {photo !== null && <PhotoViewer refs={viewable} start={photo} onClose={() => setPhoto(null)} />}
    </div>
  );
};

export default EntryView;
