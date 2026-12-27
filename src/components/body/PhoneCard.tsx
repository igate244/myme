// src/components/body/PhoneCard.tsx — スマホの使用時間：その日によく使ったアプリと、寝る前の1時間
import React from "react";
import { useText, type PhoneDay } from "../../domain/phone";
import { cardStyle, LINE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { ACCENT_BODY } from "./charts";

/** まだ一度も届いていないときの案内 */
export const PHONE_HINT = "中継アプリで許可して「今すぐ同期」を押すと入ります";

/** よく使ったアプリ（長い順）。棒は、いちばん長いアプリとくらべた長さ */
export const PhoneApps: React.FC<{ phone?: PhoneDay }> = ({ phone }) =>
  !phone || phone.apps.length === 0 ? null : (
    <div style={{ ...cardStyle, marginBottom: 0, padding: "14px 16px" }}>
      <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>よく使ったアプリ</div>
      {phone.apps.map((a) => (
        <div key={a.name} style={{ marginTop: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, fontSize: "0.86rem", color: TEXT_MAIN }}>
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
            <span style={{ whiteSpace: "nowrap", color: TEXT_SUB }}>{useText(a.min)}</span>
          </div>
          <div style={{ height: 3, borderRadius: 2, background: LINE, marginTop: 6, overflow: "hidden" }}>
            <div style={{ height: 3, width: `${(a.min / phone.apps[0].min) * 100}%`, background: ACCENT_BODY, opacity: 0.6 }} />
          </div>
        </div>
      ))}
    </div>
  );

/** 点の内訳の下に添える1行。点の計算には入れない */
export const BeforeBed: React.FC<{ min: number | null }> = ({ min }) =>
  min === null ? null : (
    <div style={{ marginTop: 14, paddingTop: 10, borderTop: `1px solid ${LINE}`, display: "flex", alignItems: "baseline", gap: 8, fontSize: "0.84rem", color: TEXT_SUB }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        寝る前1時間のスマホ
        <span style={{ marginLeft: 8, fontSize: "0.72rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>点には入れない</span>
      </span>
      <span style={{ whiteSpace: "nowrap", color: TEXT_MAIN }}>{useText(min)}</span>
    </div>
  );
