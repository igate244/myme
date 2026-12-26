// src/components/hibi/DraftNote.tsx — 書いてある日記に、保存していない続き（写真・文）が残っているときの1行（2026-12-26）
// 写真を選んだあと保存せずに閉じると、写真はドライブに上がるのに日記には出ず、残っていることも分からなかった。
import React, { useEffect, useMemo, useState } from "react";
import { adoptNewDraft, clearDraft, draftLeft } from "../../domain/diaryDraft";
import type { DiaryEntry } from "../../domain/models";
import { ACCENT, LINE_2, TEXT_SUB, secondaryButtonStyle } from "../uiStyles";
import { DRAFT_EVENT } from "./DiaryEditor";
import { resolveRef } from "./uploadQueue";

export const noteBox: React.CSSProperties = { border: `1px solid ${LINE_2}`, borderRadius: 12, padding: "10px 12px", marginTop: 12, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: "0.8rem", color: TEXT_SUB, lineHeight: 1.6 };
export const noteMain: React.CSSProperties = { ...secondaryButtonStyle, padding: "6px 12px", fontSize: "0.8rem", border: `1px solid ${ACCENT}`, color: ACCENT, fontWeight: 700 };
export const noteSub: React.CSSProperties = { ...secondaryButtonStyle, padding: "6px 12px", fontSize: "0.8rem" };

const DraftNote: React.FC<{ entry: DiaryEntry; first: boolean; editing: boolean; onOpen: () => void; onAdd: (refs: string[]) => Promise<void> }> = ({ entry, first, editing, onOpen, onAdd }) => {
  const [n, setN] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const bump = (): void => setN((x) => x + 1);
    window.addEventListener(DRAFT_EVENT, bump);
    return () => window.removeEventListener(DRAFT_EVENT, bump);
  }, []);
  useEffect(() => {
    if (first && !editing && adoptNewDraft(entry, resolveRef)) setN((x) => x + 1);
  }, [entry, first, editing, n]);
  // 書く画面を閉じたとき・日記が変わったときに見直す
  const left = useMemo(() => (editing ? null : draftLeft(entry, resolveRef)), [entry, editing, n]);
  if (!left) return null;
  const add = (): void => {
    setBusy(true);
    onAdd(left.photos)
      .then(() => {
        if (!left.text) clearDraft(entry, entry.date);
      })
      .catch((e: unknown) => {
        console.error(e);
        window.alert("日記に入れられなかった。電波のいい所でもう一度やってみて");
      })
      .finally(() => setBusy(false));
  };
  return (
    <div role="note" style={noteBox} onClick={(e) => e.stopPropagation()}>
      <span style={{ flex: "1 1 100%" }}>
        {left.photos.length > 0 ? `保存していない写真・動画が${left.photos.length}個あるよ` : "書きかけの続きがあるよ"}
      </span>
      {left.photos.length > 0 && (
        <button type="button" onClick={add} disabled={busy} style={noteMain}>
          {busy ? "入れてる…" : "日記に入れる"}
        </button>
      )}
      <button type="button" onClick={onOpen} style={left.photos.length > 0 ? noteSub : noteMain}>
        続きを開く
      </button>
    </div>
  );
};

export default DraftNote;
