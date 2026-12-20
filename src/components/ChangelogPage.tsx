// src/components/ChangelogPage.tsx — 改訂履歴（設定から開く。中身は src/changelog.ts）
import React from "react";
import { CHANGELOG } from "../changelog";
import { BG_COLOR, LINE, SURFACE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, secondaryButtonStyle } from "./uiStyles";

const ChangelogPage: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: BG_COLOR, display: "flex", flexDirection: "column" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "calc(10px + env(safe-area-inset-top)) 12px 10px", borderBottom: `1px solid ${LINE}` }}>
      <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, border: "none", padding: "8px 6px" }}>
        ‹ 設定
      </button>
      <span style={{ flex: 1, textAlign: "center", fontWeight: 700, color: TEXT_MAIN }}>改訂履歴</span>
      <span style={{ width: 56 }} />
    </div>
    <div style={{ flex: 1, overflowY: "auto", padding: "14px 14px 32px", maxWidth: 640, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
      {CHANGELOG.map((r, i) => (
        <section key={r.version} style={{ background: SURFACE, border: `1px solid ${i === 0 ? `${ACCENT}66` : LINE}`, borderRadius: 14, padding: "12px 14px", marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
            <span style={{ fontWeight: 800, color: i === 0 ? ACCENT : TEXT_MAIN }}>v{r.version}</span>
            <span style={{ fontSize: "0.9rem", color: TEXT_MAIN, fontWeight: 700 }}>{r.title}</span>
            <span style={{ marginLeft: "auto", fontSize: "0.72rem", color: TEXT_MUTED }}>{r.date.replaceAll("-", "/")}</span>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, color: TEXT_SUB, fontSize: "0.82rem", lineHeight: 1.7 }}>
            {r.changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  </div>
);

export default ChangelogPage;
