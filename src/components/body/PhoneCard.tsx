// src/components/body/PhoneCard.tsx — スマホの使用時間：案内の文と、寝る前の1時間
import React from "react";
import { useText } from "../../domain/phone";
import { LINE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

/** まだ一度も届いていないときの案内 */
export const PHONE_HINT = "中継アプリで許可して「今すぐ同期」を押すと入ります";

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
