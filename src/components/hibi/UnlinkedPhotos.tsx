// src/components/hibi/UnlinkedPhotos.tsx — ドライブにあるのに、日記に出ていない写真を見つけて戻す（2026-12-26）
// 上がったあとで日記とのつながりだけ切れた写真を、載せ直さずに戻せるようにした。勝手には入れない（本人が押す）。
import React, { useEffect, useMemo, useState } from "react";
import { draftPhotos } from "../../domain/diaryDraft";
import type { DiaryEntry } from "../../domain/models";
import { driveIdsOf, unlinkedUploads } from "../../domain/photos";
import { driveService } from "../../infrastructure/GoogleDriveService";
import DiaryPhoto from "./DiaryPhoto";
import { noteBox, noteMain, noteSub } from "./DraftNote";
import { ignoredIds, ignorePhotos } from "./photoIgnore";
import { isUploading, resolveRefs, subscribeQueue } from "./uploadQueue";

/** MYME で日記に写真を足せるようになった日。これより前の日は探さない */
const SINCE = "2026-12-20";
const SHOW = 8;
type Found = Array<{ id: string; name: string }>;

const UnlinkedPhotos: React.FC<{ date: string; entries: DiaryEntry[]; editing: boolean; onAdd: (refs: string[]) => Promise<void> }> = ({ date, entries, editing, onAdd }) => {
  const [files, setFiles] = useState<Found>([]);
  const [busy, setBusy] = useState(false);
  const [n, setN] = useState(0);

  // その日を開いたとき、ドライブにつながっていれば1回だけ名前を見に行く。上げている間は、つながる前のものが混ざるので見ない
  useEffect(() => {
    if (date < SINCE) return;
    let alive = true;
    let asked = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = (): void => {
      clearTimeout(timer);
      if (asked || !driveService.isSignedIn) return;
      if (isUploading()) {
        timer = setTimeout(look, 800);
        return;
      }
      asked = true;
      driveService.listDiaryFiles(date).then(
        (list) => alive && setFiles(list),
        (e: unknown) => {
          asked = false;
          console.error(e);
        },
      );
    };
    look();
    const offD = driveService.subscribe(look);
    const offQ = subscribeQueue(() => {
      asked = false;
      clearTimeout(timer);
      timer = setTimeout(look, 1500);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      offD();
      offQ();
    };
  }, [date]);

  const lost = useMemo(() => {
    if (files.length === 0 || editing || isUploading()) return [];
    const used = ignoredIds();
    for (const ref of resolveRefs([...entries.flatMap((e) => e.photos ?? []), ...draftPhotos()])) for (const id of driveIdsOf(ref)) used.add(id);
    return unlinkedUploads(files, (id) => used.has(id));
  }, [files, entries, editing, n]);

  if (lost.length === 0) return null;
  const add = (): void => {
    setBusy(true);
    onAdd(lost)
      .catch((e: unknown) => {
        console.error(e);
        window.alert("日記に入れられなかった。電波のいい所でもう一度やってみて");
      })
      .finally(() => setBusy(false));
  };
  return (
    <div role="note" style={{ ...noteBox, marginTop: 0, marginBottom: 12 }}>
      <span style={{ flex: "1 1 100%" }}>ドライブにあるのに、日記に出ていない写真・動画が{lost.length}個あるよ</span>
      <span style={{ flex: "1 1 100%", display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
        {lost.slice(0, SHOW).map((r) => (
          <DiaryPhoto key={r} fileId={r} size={56} />
        ))}
        {lost.length > SHOW && <span>ほか{lost.length - SHOW}</span>}
      </span>
      <button type="button" onClick={add} disabled={busy} style={noteMain}>
        {busy ? "入れてる…" : "日記に入れる"}
      </button>
      <button
        type="button"
        onClick={() => {
          ignorePhotos(lost);
          setN((x) => x + 1);
        }}
        style={noteSub}
      >
        いらない
      </button>
    </div>
  );
};

export default UnlinkedPhotos;
