// src/components/kiroku/DriveMovie.tsx — もうドライブにある動画を付ける欄（2026-12-30 本人「そのリンクも貼れるといい」）
import React, { useState } from "react";
import { SURFACE_2, TEXT_MUTED, TEXT_SUB, errorTextStyle, inputStyle, secondaryButtonStyle, soft } from "../uiStyles";
import { driveIdIn, linkProblem } from "./linkedMovies";

const button: React.CSSProperties = { ...secondaryButtonStyle, border: "none", borderRadius: 999, width: "100%", padding: "10px 14px", marginTop: 9, fontSize: "0.86rem" };

/** onPick：id が null なら、ドライブの動画の一覧から選ぶ */
const DriveMovie: React.FC<{ busy: boolean; onPick: (id: string | null) => void }> = ({ busy, onPick }) => {
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const go = (text: string): void => {
    const id = driveIdIn(text);
    if (text && !id) return setError(linkProblem(text));
    setError(null);
    onPick(id);
  };
  /** コピーしてあるリンクを読んで、そのまま選ぶ画面へ。読めない端末では、貼る欄を使ってもらう */
  const paste = async (): Promise<void> => {
    const text = (await navigator.clipboard.readText().catch(() => "")).trim();
    if (!text) return setError("コピーしたリンクを読めなかった。上の欄に貼ってね");
    if (driveIdIn(text)) setLink(text);
    go(text);
  };
  return (
    <section aria-label="ドライブの動画" style={{ marginTop: 10, padding: "12px 12px 13px", borderRadius: 14, background: SURFACE_2 }}>
      <span style={{ display: "block", fontSize: "0.76rem", color: TEXT_SUB, marginBottom: 7 }}>ドライブにある動画を付ける</span>
      <input type="url" inputMode="url" aria-label="動画のリンク" placeholder="リンクを貼る（空でもいい）" value={link} onChange={(e) => (setError(null), setLink(e.target.value))} style={{ ...inputStyle, fontSize: "0.86rem" }} />
      {!link.trim() && typeof navigator.clipboard?.readText === "function" && (
        <button type="button" disabled={busy} onClick={() => void paste()} style={{ ...button, ...soft }}>
          コピーしたリンクの動画を選ぶ
        </button>
      )}
      <button type="button" disabled={busy} onClick={() => go(link.trim())} style={{ ...button, ...(link.trim() ? soft : { background: SURFACE_2 }) }}>
        {busy ? "読んでいる…" : link.trim() ? "この動画を選ぶ" : "ドライブの中から選ぶ"}
      </button>
      {error && <p style={{ ...errorTextStyle, margin: "8px 0 0" }}>{error}</p>}
      <p style={{ margin: "9px 0 0", fontSize: "0.72rem", lineHeight: 1.65, color: TEXT_MUTED }}>選んだその動画だけ、sukulog のサーバーに読む許可を付けるよ。見られるのは共有している人だけ。動画は元の場所のままで、写しも作らない</p>
    </section>
  );
};

export default DriveMovie;
