// src/components/ReadingImportCard.tsx — 読書記録アプリのデータを取り込む（設定の中、2026-12-20 夜）
// 読書記録アプリ側は変えない。そちらで書き出した JSON を選ぶだけ。押したときだけ動き、取り込み直すと入れかわる。
import React, { useEffect, useRef, useState } from "react";
import { useLifeStore } from "../domain/LifeStoreContext";
import { parseReadingBackup, ReadingImportError } from "../domain/readingLog";
import { todayString } from "./strategy/common";
import { cardStyle, primaryButtonStyle, errorTextStyle, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT } from "./uiStyles";

const ReadingImportCard: React.FC = () => {
  const store = useLifeStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [info, setInfo] = useState<{ count: number; importedAt?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    store.getReadingLog().then((r) => setInfo({ count: r.books.length, importedAt: r.importedAt }), () => setInfo({ count: 0 }));
  }, [store]);

  const onFile = async (file: File): Promise<void> => {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const books = parseReadingBackup(await file.text());
      if (books.length === 0) throw new ReadingImportError("読み終えた本が見つからなかった");
      const at = todayString();
      await store.saveReadingLog(books, at);
      setInfo({ count: books.length, importedAt: at });
      const comics = books.filter((b) => b.kind === "comic").length;
      setMsg(`本 ${books.length - comics}作品・漫画 ${comics}作品を取り込んだ`);
    } catch (e) {
      console.error(e);
      setError(e instanceof ReadingImportError ? e.message : "取り込めなかった");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div style={{ ...cardStyle, margin: "16px 0 0", padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={{ fontSize: "0.95rem", fontWeight: 700, color: TEXT_MAIN }}>読書記録アプリから取り込む</span>
      <span style={{ fontSize: "0.78rem", color: TEXT_SUB, lineHeight: 1.7 }}>
        読書記録アプリの設定で「JSON をエクスポート」したファイル（表紙画像は外すと軽い）か、ドライブの「読書記録アプリ」フォルダの reading-log_latest.json を選ぶ。読み終えた本・漫画が、日記の画面・インプットの記録・日記に聞く・作戦会議・COREの好きなものにつながる。
      </span>
      {info && info.count > 0 && (
        <span style={{ fontSize: "0.78rem", color: ACCENT }}>
          {info.count}作品を取り込み済み{info.importedAt ? `（${info.importedAt.replaceAll("-", "/")}）` : ""}
        </span>
      )}
      {msg && <span style={{ fontSize: "0.82rem", color: ACCENT }}>{msg}</span>}
      {error && <p style={errorTextStyle}>{error}</p>}
      <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} style={primaryButtonStyle}>
        {busy ? "取り込み中…" : info && info.count > 0 ? "取り込み直す（入れかわる）" : "ファイルを選んで取り込む"}
      </button>
      <span style={{ fontSize: "0.7rem", color: TEXT_MUTED }}>読書記録アプリのデータは変わらない。MYMEには読み終えたものだけ、表紙なしで入る。</span>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
        }}
      />
    </div>
  );
};

export default ReadingImportCard;
