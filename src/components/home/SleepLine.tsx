// src/components/home/SleepLine.tsx — ホームの調子の下に小さく出す、昨夜の睡眠と点。押すと点の内訳（からだの睡眠のページ）
import React from "react";
import { formatMinutes } from "../../domain/body";
import { setNewIntent, type OpenFn } from "../../navigation";
import { useBodyDays } from "../hibi/BodyRow";
import { TEXT_MAIN, TEXT_MUTED } from "../uiStyles";

/** 今朝の記録がまだ届いていない・付けて寝なかった日は、何も出さない（催促しない） */
const SleepLine: React.FC<{ today: string; onOpen: OpenFn }> = ({ today, onOpen }) => {
  const { body, scores } = useBodyDays();
  const min = body.find((d) => d.date === today)?.sleepMin ?? null;
  if (min === null || min <= 0) return null;
  const total = scores[today]?.total ?? null;
  return (
    <button
      type="button"
      onClick={() => {
        setNewIntent("sleep");
        onOpen("body");
      }}
      style={{ display: "flex", alignItems: "baseline", justifyContent: "center", gap: 10, width: "100%", minHeight: 32, padding: "4px 8px", background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.76rem", whiteSpace: "nowrap" }}
    >
      <span>昨夜の睡眠</span>
      <span style={{ color: TEXT_MAIN, fontSize: "0.86rem" }}>{formatMinutes(min)}</span>
      {total !== null && (
        <span>
          <span style={{ color: TEXT_MAIN, fontSize: "0.86rem" }}>{total}</span> 点
        </span>
      )}
      <span aria-hidden="true">›</span>
    </button>
  );
};

export default SleepLine;
