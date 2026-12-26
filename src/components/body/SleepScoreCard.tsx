// src/components/body/SleepScoreCard.tsx — 睡眠の点（大きい数字の横）と、その内訳（どこで何点減ったか）
import React from "react";
import { coverNote, type SleepScore } from "../../domain/sleepScore";
import { cardStyle, LINE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { ACCENT_BODY } from "./charts";

/** 睡眠時間の横に小さく出す点。出せない日は何も出さない */
export const ScoreAside: React.FC<{ score?: SleepScore }> = ({ score }) =>
  score?.total == null ? null : (
    <span style={{ float: "right", fontSize: "1.25rem", color: ACCENT_BODY, whiteSpace: "nowrap" }}>
      {score.total}
      <span style={{ fontSize: "0.72rem", fontWeight: 400, color: TEXT_MUTED, marginLeft: 3 }}>点</span>
    </span>
  );

/** 内訳。睡眠の記録が無い日は出さない */
export const ScoreCard: React.FC<{ score?: SleepScore }> = ({ score }) => {
  if (!score) return null;
  const note = coverNote(score);
  return (
    <div style={{ ...cardStyle, marginBottom: 0, padding: "14px 16px" }}>
      <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>点の内訳</div>
      {score.items.map((i) => (
        <div key={i.key} style={{ marginTop: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: "0.84rem", color: TEXT_MAIN }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              {i.label}
              <span style={{ color: TEXT_SUB, marginLeft: 8 }}>{i.value === "—" ? "" : i.value}</span>
            </span>
            <span style={{ whiteSpace: "nowrap", color: i.got === null ? TEXT_MUTED : TEXT_MAIN }}>
              {i.got ?? "—"}
              <span style={{ fontSize: "0.7rem", color: TEXT_MUTED }}> / {i.max}</span>
            </span>
          </div>
          <div style={{ height: 3, borderRadius: 2, background: LINE, marginTop: 6, overflow: "hidden" }}>
            {i.got !== null && <div style={{ height: 3, width: `${(i.got / i.max) * 100}%`, background: ACCENT_BODY, opacity: 0.6 }} />}
          </div>
          {i.note && <div style={{ marginTop: 4, fontSize: "0.72rem", lineHeight: 1.5, color: TEXT_MUTED }}>{i.note}</div>}
        </div>
      ))}
      {note && <div style={{ marginTop: 14, paddingTop: 10, borderTop: `1px solid ${LINE}`, fontSize: "0.74rem", lineHeight: 1.6, color: TEXT_SUB }}>{note}</div>}
    </div>
  );
};
