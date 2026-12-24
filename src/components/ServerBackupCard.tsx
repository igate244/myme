// src/components/ServerBackupCard.tsx — 毎朝4時のサーバーのバックアップ（2026-12-23）
// MYME を開いていなくても、毎朝4時（日本時間）にサーバーが全部のデータをドライブの「MYME 毎朝」に書き出す。
// ここで一度「使い始める」を押すと、MYME がそのフォルダと2つのファイルを作って、サーバーに書き換えの許可（共有）を出す。
import React, { useEffect, useState } from "react";
import { useLifeStore } from "../domain/LifeStoreContext";
import type { ServerBackupConfig, ServerBackupLast } from "../domain/LifeStore";
import { driveService } from "../infrastructure/GoogleDriveService";
import { getIdToken } from "../infrastructure/firebaseClient";
import { SERVER_BACKUP_ACCOUNT, SERVER_BACKUP_NOW_URL } from "../config";
import { cardStyle, primaryButtonStyle, secondaryButtonStyle, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, DANGER_COLOR, OK_COLOR } from "./uiStyles";

const when = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
};

const ServerBackupCard: React.FC<{ driveReady: boolean }> = ({ driveReady }) => {
  const store = useLifeStore();
  const [config, setConfig] = useState<ServerBackupConfig | null>(null);
  const [last, setLast] = useState<ServerBackupLast | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const reload = async (): Promise<void> => {
    try {
      const r = await store.getServerBackup();
      setConfig(r.config);
      setLast(r.last);
    } catch (e) {
      console.error(e);
    } finally {
      setLoaded(true);
    }
  };
  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  const start = async (): Promise<void> => {
    setBusy(true);
    setMsg(null);
    try {
      const ids = await driveService.userAction(() => driveService.setupServerBackupFiles(SERVER_BACKUP_ACCOUNT));
      const next: ServerBackupConfig = { ...ids, sharedWith: SERVER_BACKUP_ACCOUNT, startedAt: new Date().toISOString() };
      await store.saveServerBackup(next);
      setConfig(next);
      setMsg("ドライブに「MYME 毎朝」フォルダを作った。サーバーの準備が済んでいれば「今すぐ試す」で確かめられる。");
    } catch (e) {
      console.error(e);
      setMsg(e instanceof Error ? `うまくいかなかった：${e.message}` : "うまくいかなかった");
    } finally {
      setBusy(false);
    }
  };

  // サーバーのアカウントが変わったとき（2026-12-24）、今のファイルを新しいアカウントに共有し直す
  const reshare = async (): Promise<void> => {
    if (!config) return;
    setBusy(true);
    setMsg(null);
    try {
      await driveService.userAction(() => driveService.shareServerBackupFiles([config.backupFileId, config.todoFileId], SERVER_BACKUP_ACCOUNT));
      const next = { ...config, sharedWith: SERVER_BACKUP_ACCOUNT };
      await store.saveServerBackup(next);
      setConfig(next);
      setMsg("共有し直した。");
    } catch (e) {
      console.error(e);
      setMsg(e instanceof Error ? `うまくいかなかった：${e.message}` : "うまくいかなかった");
    } finally {
      setBusy(false);
    }
  };

  const tryNow = async (): Promise<void> => {
    setBusy(true);
    setMsg("サーバーで書き出しています…");
    try {
      const token = await getIdToken();
      if (!token) throw new Error("ログインし直してから試してね");
      const res = await fetch(SERVER_BACKUP_NOW_URL, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; bytes?: number };
      if (!res.ok || !body.ok) throw new Error(body.error ?? `サーバーが応えなかった（${res.status}）`);
      setMsg(`書き出せた（${Math.round((body.bytes ?? 0) / 1024).toLocaleString()}KB）。`);
    } catch (e) {
      console.error(e);
      setMsg(e instanceof Error ? `失敗：${e.message}` : "失敗した");
    } finally {
      setBusy(false);
      void reload();
    }
  };

  if (!loaded) return null;
  return (
    <div style={{ ...cardStyle, margin: "16px 0 0", padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={{ color: TEXT_MAIN, fontWeight: 700, fontSize: "0.95rem" }}>毎朝4時のバックアップ（サーバー）</span>
      <span style={{ fontSize: "0.78rem", color: TEXT_SUB, lineHeight: 1.7 }}>
        MYMEを開いていなくても、毎朝4時に全部のデータと今日のToDoを、ドライブの「MYME 毎朝」フォルダに書き出す。前の日の分はドライブの「版の履歴」に30日ほど残る。
      </span>
      {last && (
        <span style={{ fontSize: "0.78rem", color: last.ok ? OK_COLOR : DANGER_COLOR }}>
          前回：{when(last.at)} {last.ok ? `書き出せた（${Math.round((last.bytes ?? 0) / 1024).toLocaleString()}KB）` : `失敗（${last.error ?? "わからない"}）`}
        </span>
      )}
      {msg && <span style={{ fontSize: "0.78rem", color: TEXT_SUB, lineHeight: 1.6 }}>{msg}</span>}
      {!config ? (
        <button type="button" disabled={busy || !driveReady} onClick={() => void start()} style={primaryButtonStyle}>
          {busy ? "準備しています…" : "毎朝4時のバックアップを使い始める"}
        </button>
      ) : config.sharedWith !== SERVER_BACKUP_ACCOUNT ? (
        <button type="button" disabled={busy || !driveReady} onClick={() => void reshare()} style={primaryButtonStyle}>
          {busy ? "共有しています…" : "サーバーに共有し直す"}
        </button>
      ) : (
        <button type="button" disabled={busy} onClick={() => void tryNow()} style={secondaryButtonStyle}>
          {busy ? "書き出しています…" : "今すぐ試す"}
        </button>
      )}
      {!driveReady && !config && <span style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>先に上の「Googleアカウントと連携する」を押してね。</span>}
    </div>
  );
};

export default ServerBackupCard;
