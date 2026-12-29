// src/family/Welcome.tsx — 入口（ログイン前と、招待されていないアドレスだった時）
import React, { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { DANGER_COLOR, TEXT_SUB, outerStyle } from "../components/uiStyles";
import { FAMILY_APP } from "./config";
import { Mark, bigButton, quietButton, small } from "./ui";

/** ほかのアプリの中の画面では、Google のログインができない */
const inside = (): "line" | "other" | null => {
  const ua = navigator.userAgent;
  return /\bLine\//i.test(ua) ? "line" : /FBAN|FBAV|Instagram|Twitter/i.test(ua) ? "other" : null;
};
const outside = (): string => `${location.origin}/?openExternalBrowser=1`;

const Frame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ ...outerStyle, justifyContent: "center" }}>
    <div style={{ width: "100%", maxWidth: 440, padding: "32px 28px calc(48px + env(safe-area-inset-bottom))", textAlign: "center", overflowWrap: "anywhere" }}>
      <span style={{ display: "inline-block", borderRadius: 25, boxShadow: "0 0 0 1px rgba(255,244,228,.08), 0 14px 34px rgba(0,0,0,.45)" }}>
        <Mark size={104} />
      </span>
      {children}
    </div>
  </div>
);

export const Welcome: React.FC = () => {
  const { login, error } = useAuth();
  const [busy, setBusy] = useState(false);
  const app = inside();
  return (
    <Frame>
      <h1 style={{ margin: "26px 0 4px", fontSize: "1.65rem", fontWeight: 600, letterSpacing: "0.03em" }}>{FAMILY_APP.name}</h1>
      <p style={{ margin: "0 0 56px", color: TEXT_SUB, fontSize: "0.96rem" }}>{FAMILY_APP.tagline}</p>
      {app === "line" ? (
        <a href={outside()} style={{ ...bigButton, textDecoration: "none" }}>
          いつものブラウザで開く
        </a>
      ) : app === "other" ? (
        <p style={{ ...small, color: TEXT_SUB }}>この画面ではログインできないよ。右上などの「…」から、Chrome か Safari で開いてね</p>
      ) : (
        <button type="button" disabled={busy} onClick={() => { setBusy(true); void login().finally(() => setBusy(false)); }} style={bigButton}>
          {busy ? "ログインしている…" : "Google でログイン"}
        </button>
      )}
      {error && <p style={{ ...small, color: DANGER_COLOR, marginTop: 14 }}>ログインできなかった。もう一度やってみてね</p>}
      <p style={{ ...small, marginTop: 18 }}>招待された家族だけが開けるよ</p>
    </Frame>
  );
};

export const NotInvited: React.FC<{ email: string | null; onRetry: () => void }> = ({ email, onRetry }) => {
  const { logout } = useAuth();
  return (
    <Frame>
      <h1 style={{ margin: "26px 0 10px", fontSize: "1.2rem", fontWeight: 600 }}>このアドレスでは開けないよ</h1>
      <p style={{ margin: "0 0 8px", color: TEXT_SUB, fontSize: "0.96rem" }}>{email}</p>
      <p style={{ ...small, margin: "0 0 36px" }}>招待してくれた人に、このアドレスを伝えてね。ほかのアドレスで招待されているなら、入り直してね</p>
      <button type="button" onClick={() => void logout()} style={bigButton}>
        ほかのアドレスで入る
      </button>
      <button type="button" onClick={onRetry} style={quietButton}>
        もう一度ためす
      </button>
    </Frame>
  );
};
