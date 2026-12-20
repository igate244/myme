// src/components/linked/DriveLinkRow.tsx — 設定の取り込みカードの中：ドライブのファイルを一度選ぶ／最新を取り込む（2026-12-21）
import React, { useEffect, useState } from "react";
import type { DriveLink } from "../../domain/LifeStore";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { pickDriveFile } from "../../infrastructure/drivePicker";
import { primaryButtonStyle, errorTextStyle, TEXT_SUB, TEXT_MUTED, ACCENT } from "../uiStyles";
import { importLinked, LINK_QUERY, shortTime, type LinkKind } from "./linkedImport";

const DriveLinkRow: React.FC<{ kind: LinkKind; onImported?: () => void }> = ({ kind, onImported }) => {
  const store = useLifeStore();
  const [link, setLink] = useState<DriveLink | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    store.getDriveLink(kind).then(setLink, () => undefined);
  }, [store, kind]);

  const run = async (l: DriveLink, force: boolean): Promise<void> => {
    setBusy("取り込み中…");
    setError(null);
    setMsg(null);
    try {
      const r = await importLinked(store, kind, l, force);
      if (r) {
        setLink(r.link);
        setMsg(`${r.summary}を取り込んだ（ドライブのファイルは ${shortTime(r.link.importedModified)} 更新）`);
        onImported?.();
      } else setMsg("もう最新を取り込んである");
    } catch (e) {
      console.error(e);
      setError(e instanceof Error && /ゴミ箱|形式|見つから|読めな/.test(e.message) ? e.message : "取り込めなかった。ドライブのつながりを確かめて、だめなら選び直してね");
    } finally {
      setBusy(null);
    }
  };

  const choose = async (): Promise<void> => {
    setError(null);
    setMsg(null);
    try {
      const f = await pickDriveFile(LINK_QUERY[kind]);
      if (!f) return;
      const l: DriveLink = { id: f.id, name: f.name };
      await store.saveDriveLink(kind, l);
      setLink(l);
      await run(l, true);
    } catch (e) {
      console.error(e);
      setError("ドライブのファイル選びが開けなかった。下の「端末のファイルから選ぶ」でも取り込める");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {link ? (
        <>
          <span style={{ fontSize: "0.78rem", color: TEXT_SUB, lineHeight: 1.6 }}>
            ドライブの {link.name} とつながっている。アプリを開いたとき、更新されていれば自動で取り込む。
            {link.importedModified && <span style={{ display: "block", color: TEXT_MUTED }}>最後に取り込んだのはファイルが {shortTime(link.importedModified)} に更新された分</span>}
          </span>
          <button type="button" disabled={busy !== null} onClick={() => void run(link, true)} style={primaryButtonStyle}>
            {busy ?? "最新を取り込む"}
          </button>
          <button type="button" onClick={() => void choose()} style={{ background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.74rem", padding: 0, alignSelf: "flex-start" }}>
            ファイルを選び直す
          </button>
        </>
      ) : (
        <button type="button" disabled={busy !== null} onClick={() => void choose()} style={primaryButtonStyle}>
          {busy ?? "ドライブから選ぶ（最初の1回だけ）"}
        </button>
      )}
      {msg && <span style={{ fontSize: "0.8rem", color: ACCENT }}>{msg}</span>}
      {error && <p style={errorTextStyle}>{error}</p>}
    </div>
  );
};

export default DriveLinkRow;
