// src/components/hibi/UploadBar.tsx — 写真・動画のアップ待ち（uploadQueue）を裏で上げて、待ちがあるときだけ1行出す
// ドライブにつながっていれば、写真はすぐ・動画は Wi-Fi のときに上げる。上がった分は日記に自動で出る
import React, { useEffect, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { DiaryEntry } from "../../domain/models";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { LINE, TEXT_MUTED, TEXT_SUB, secondaryButtonStyle } from "../uiStyles";
import { backfillThumbs } from "./photoThumbs";
import { isUploading, processQueue, queueCounts, subscribeQueue, subscribeWorking } from "./uploadQueue";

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
  const [working, setWorking] = useState(isUploading);
  const [linked, setLinked] = useState(() => driveService.isSignedIn);

  useEffect(() => {
    let alive = true;
    const refresh = (): void => void queueCounts().then((c) => alive && setWaiting(c), () => undefined);
    const kick = (): void => void processQueue(store).catch((e: unknown) => console.error(e));
    refresh();
    kick();
    const offQ = subscribeQueue(refresh);
    const offW = subscribeWorking(() => alive && setWorking(isUploading()));
    const offD = driveService.subscribe(() => {
      if (alive) setLinked(driveService.isSignedIn);
      kick();
    });
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    window.addEventListener("online", kick);
    conn?.addEventListener?.("change", kick);
    return () => {
      alive = false;
      offQ();
      offW();
      offD();
      window.removeEventListener("online", kick);
      conn?.removeEventListener?.("change", kick);
    };
  }, [store]);

  const count = waiting.photos + waiting.videos;
  // 途中で失敗したものは待ちに残る。画面を見ている間は、間をあけながら自動でやり直す（30秒 → 1分 → … → 8分）
  useEffect(() => {
    if (count === 0) return;
    let wait = 30_000;
    let timer: ReturnType<typeof setTimeout>;
    const next = (): void => {
      timer = setTimeout(() => {
        setLinked(driveService.isSignedIn);
        if (document.visibilityState === "visible" && !isUploading()) {
          void processQueue(store).catch((e: unknown) => console.error(e));
          wait = Math.min(wait * 2, 8 * 60_000);
        }
        next();
      }, wait);
    };
    next();
    return () => clearTimeout(timer);
  }, [store, count]);

  /** 「今すぐ上げる」：押した流れでドライブにつないでから、動画も含めて全部上げる */
  const pushNow = (): void => {
    setPushing(true);
    (driveService.isSignedIn ? Promise.resolve() : driveService.signIn())
      .then(() => processQueue(store, { force: true }))
      .catch((e: unknown) => console.error(e))
      .finally(() => setPushing(false));
  };

  if (count === 0) return null;
  const busy = pushing || working;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, border: `1px solid ${LINE}`, borderRadius: 12, padding: "8px 10px", marginBottom: 12, fontSize: "0.8rem", color: TEXT_SUB }}>
      <span style={{ flex: 1 }}>
        {busy ? "ドライブに上げているところ" : "アップ待ち"}：{[waiting.photos ? `写真${waiting.photos}` : "", waiting.videos ? `動画${waiting.videos}` : ""].filter(Boolean).join("・")}
        {busy ? null : !linked ? (
          <span style={{ color: TEXT_MUTED }}>（ドライブにつなぐと上がる）</span>
        ) : waiting.wifi ? (
          <span style={{ color: TEXT_MUTED }}>（たくさんあるから、Wi-Fiのときに上げる）</span>
        ) : (
          waiting.videos > 0 && <span style={{ color: TEXT_MUTED }}>（動画はWi-Fiのときに上げる）</span>
        )}
      </span>
      <button type="button" onClick={pushNow} disabled={busy} style={{ ...secondaryButtonStyle, padding: "5px 10px", fontSize: "0.78rem", flexShrink: 0 }}>
        {busy ? "上げ中…" : linked ? "今すぐ上げる" : "つないで上げる"}
      </button>
    </div>
  );
};

export default UploadBar;
