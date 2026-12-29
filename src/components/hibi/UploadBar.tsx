// src/components/hibi/UploadBar.tsx — 写真・動画のアップ待ち（uploadQueue）を裏で上げて、待ちがあるときだけ1行出す
// ドライブにつながっていれば、写真はすぐ・動画は Wi-Fi のときに上げる。上がった分は日記に自動で出る
import React, { useEffect, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { DiaryEntry } from "../../domain/models";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { LINE, TEXT_MUTED, TEXT_SUB, secondaryButtonStyle } from "../uiStyles";
import { backfillThumbs } from "./photoThumbs";
import { processQueue, queueCounts, subscribeQueue } from "./uploadQueue";

const UploadBar: React.FC<{ entries: DiaryEntry[]; loaded: boolean }> = ({ entries, loaded }) => {
  const store = useLifeStore();

  // ドライブにつながっている間に、前の写真の小さい版をクラウドへ（次から連携が切れていても一覧に出る）
  useEffect(() => {
    if (!loaded) return;
    const run = (): void => void backfillThumbs(store, entries);
    run();
    return driveService.subscribe(run);
  }, [store, loaded, entries]);

  return <UploadWaiting />;
};

/** 待ちを裏で上げて、待ちがあるときだけ1行出す（日記と、子どもの成長で使う） */
export const UploadWaiting: React.FC = () => {
  const store = useLifeStore();
  const [waiting, setWaiting] = useState({ photos: 0, videos: 0, wifi: false });
  const [pushing, setPushing] = useState(false);

  useEffect(() => {
    let alive = true;
    const refresh = (): void => void queueCounts().then((c) => alive && setWaiting(c), () => undefined);
    const kick = (): void => void processQueue(store).catch((e: unknown) => console.error(e));
    refresh();
    kick();
    const offQ = subscribeQueue(refresh);
    const offD = driveService.subscribe(kick);
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    window.addEventListener("online", kick);
    conn?.addEventListener?.("change", kick);
    return () => {
      alive = false;
      offQ();
      offD();
      window.removeEventListener("online", kick);
      conn?.removeEventListener?.("change", kick);
    };
  }, [store]);

  /** 「今すぐ上げる」：押した流れでドライブにつないでから、動画も含めて全部上げる */
  const pushNow = (): void => {
    setPushing(true);
    (driveService.isSignedIn ? Promise.resolve() : driveService.signIn())
      .then(() => processQueue(store, { force: true }))
      .catch((e: unknown) => console.error(e))
      .finally(() => setPushing(false));
  };

  if (waiting.photos + waiting.videos === 0) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, border: `1px solid ${LINE}`, borderRadius: 12, padding: "8px 10px", marginBottom: 12, fontSize: "0.8rem", color: TEXT_SUB }}>
      <span style={{ flex: 1 }}>
        アップ待ち：{[waiting.photos ? `写真${waiting.photos}` : "", waiting.videos ? `動画${waiting.videos}` : ""].filter(Boolean).join("・")}
        {waiting.wifi ? (
          <span style={{ color: TEXT_MUTED }}>（たくさんあるから、Wi-Fiのときに上げる）</span>
        ) : (
          waiting.videos > 0 && <span style={{ color: TEXT_MUTED }}>（動画はWi-Fiのときに上げる）</span>
        )}
      </span>
      <button type="button" onClick={pushNow} disabled={pushing} style={{ ...secondaryButtonStyle, padding: "5px 10px", fontSize: "0.78rem", flexShrink: 0 }}>
        {pushing ? "上げ中…" : "今すぐ上げる"}
      </button>
    </div>
  );
};

export default UploadBar;
