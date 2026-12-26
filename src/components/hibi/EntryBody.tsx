// src/components/hibi/EntryBody.tsx — 日記1件の中身（本文・写真・タグ・場所）と、ダブルタップ
import React from "react";
import type { DiaryEntry } from "../../domain/models";
import { isVideo } from "../../domain/photos";
import PeopleText from "../people/PeopleText";
import { LINE_2, TEXT_MAIN, TEXT_MUTED } from "../uiStyles";
import DiaryPhoto from "./DiaryPhoto";
import { isPending, resolveRef } from "./uploadQueue";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word", whiteSpace: "pre-wrap" };

/** ダブルタップのときだけ呼ぶ（1回押しはスクロールやスワイプの途中でも起きるので開かない）。2026-12-20 本人の指定 */
const lastTap = { id: "", at: 0 };
/** 日記の枠のどこをダブルタップしても開く。写真などのボタンを押したときは数えない */
export const onDoubleTap = (id: string, run: () => void) => (ev: React.MouseEvent): void => {
  if ((ev.target as HTMLElement).closest("button")) return;
  const now = Date.now();
  if (lastTap.id === id && now - lastTap.at < 450) {
    lastTap.id = "";
    run();
    return;
  }
  lastTap.id = id;
  lastTap.at = now;
};

/** 写真を押したとき：その日記の写真（動画と、まだ上がっていないものは除く）の中の何枚目か */
export type OpenPhotos = (refs: string[], index: number) => void;
const viewable = (e: DiaryEntry): string[] => (e.photos ?? []).filter((p) => !isVideo(resolveRef(p)) && !isPending(resolveRef(p)));

/**
 * 横にすべらせる列の中から始まった指の動きか（はみ出しているときだけ）。日をめくるスワイプと取り合わないように、日記の画面が見る
 */
export const inSideScroll = (target: EventTarget | null): boolean => {
  const row = (target as HTMLElement | null)?.closest?.("[data-side-scroll]");
  return Boolean(row && row.scrollWidth > row.clientWidth + 1);
};

/** 写真は1行に並べ、入り切らない分は横にすべらせて見る（2026-12-26 本人の希望）。4枚目からは少し見切れて、続きがあるのが分かる */
const photoRow: React.CSSProperties = {
  display: "flex", gap: 6, marginTop: 10, marginRight: -14, paddingRight: 14,
  overflowX: "auto", overscrollBehaviorX: "contain", touchAction: "pan-x pan-y", scrollbarWidth: "none",
};

export const EntryBody: React.FC<{ e: DiaryEntry; onPhoto: OpenPhotos; big?: boolean }> = ({ e, onPhoto, big }) => (
  <div>
    <div style={{ color: TEXT_MAIN }}>
      {e.text ? (
        <span style={{ display: "block", fontSize: big ? "1rem" : "0.93rem", lineHeight: 1.85, ...wrap }}>
          <PeopleText text={e.text} entryId={e.id} />
        </span>
      ) : (
        <span style={{ color: TEXT_MUTED, fontSize: "0.85rem" }}>（文章なし）</span>
      )}
    </div>
    {e.photos && e.photos.length > 0 && (
      <div data-side-scroll style={photoRow}>
        {e.photos.map((p) => (
          <DiaryPhoto
            key={p}
            fileId={p}
            size={!big ? 84 : e.photos!.length > 3 ? 102 : 110}
            onTap={viewable(e).includes(p) ? () => onPhoto(viewable(e), viewable(e).indexOf(p)) : undefined}
          />
        ))}
      </div>
    )}
    {(e.tags.length > 0 || e.place) && (
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 10, fontSize: "0.72rem", color: TEXT_MUTED }}>
        {e.tags.map((t) => (
          <span key={t} style={{ border: `1px solid ${LINE_2}`, borderRadius: 999, padding: "0 8px" }}>#{t}</span>
        ))}
        {e.place && <span>📍 {e.place}{e.temp !== undefined ? `  ${e.temp}℃` : ""}</span>}
      </div>
    )}
  </div>
);
