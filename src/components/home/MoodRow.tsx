// src/components/home/MoodRow.tsx — ホームの調子。1回押すと付き、同じものをもう一度押すと消える（日記・からだの画面と同じ記録）
import React from "react";
import { RATING_LABELS } from "../../domain/body";
import { useRatings } from "../hibi/BodyRow";
import { ACCENT, SURFACE_2, TEXT_SUB } from "../uiStyles";
import { Icon } from "./parts";

const MOUTH: Record<number, string> = { 1: "M8.5 16.5c1.8-2 5.2-2 7 0", 2: "M8.8 15.5h6.4", 3: "M8 14.2c1.8 2.9 6.2 2.9 8 0" };

const MoodRow: React.FC<{ today: string }> = ({ today }) => {
  const { ratings, changeRating } = useRatings();
  return (
    <div role="group" aria-label="今日の調子" style={{ display: "flex", gap: 8 }}>
      {[1, 2, 3].map((n) => {
        const on = ratings[today] === n;
        return (
          <button
            key={n}
            type="button"
            aria-pressed={on}
            aria-label={`調子：${RATING_LABELS[n]}`}
            onClick={() => changeRating(today, on ? null : n)}
            style={{ flex: 1, minWidth: 0, height: 46, padding: 0, border: "none", borderRadius: 99, background: on ? ACCENT : SURFACE_2, color: on ? "#1a160f" : TEXT_SUB, fontSize: "0.82rem", fontWeight: on ? 800 : 500, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, whiteSpace: "nowrap" }}
          >
            <Icon color={on ? "#1a160f" : TEXT_SUB} size={23}>
              <circle cx="12" cy="12" r="9.2" />
              <path d={`M9 9.6v.8M15 9.6v.8${MOUTH[n]}`} />
            </Icon>
            {RATING_LABELS[n]}
          </button>
        );
      })}
    </div>
  );
};

export default MoodRow;
