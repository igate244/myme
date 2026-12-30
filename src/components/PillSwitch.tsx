// src/components/PillSwitch.tsx — 1つの枠の中で面を切り替える（私の年表｜子どもの成長、タイムライン｜写真）
import React from "react";
import { SURFACE_2, TEXT_MUTED, soft } from "./uiStyles";

interface Props<T extends string> {
  items: Array<{ id: T; label: string }>;
  value: T;
  onChange: (id: T) => void;
  label: string;
  /** 見出しの代わりに使う大きいほう */
  big?: boolean;
  /** 横いっぱいに広げる */
  fill?: boolean;
}

function PillSwitch<T extends string>({ items, value, onChange, label, big, fill }: Props<T>): React.ReactElement {
  return (
    <div role="group" aria-label={label} style={{ display: fill ? "flex" : "inline-flex", minWidth: 0, background: SURFACE_2, borderRadius: 999, padding: 3 }}>
      {items.map((i) => {
        const on = i.id === value;
        return (
          <button
            key={i.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(i.id)}
            style={{
              border: "none",
              ...(fill ? { flex: 1, minHeight: 36, minWidth: 0 } : null),
              borderRadius: 999,
              whiteSpace: "nowrap",
              // 文字を大きくしていても、せまい画面で見出しの段からはみ出さない
              fontSize: fill ? "min(0.84rem, 3.9vw)" : big ? "min(0.92rem, 3.9vw)" : "min(0.76rem, 3.4vw)",
              fontWeight: 600,
              padding: big ? "7px min(14px, 3.2vw)" : "6px min(11px, 2.6vw)",
              letterSpacing: "0.02em",
              ...(on ? soft : { background: "transparent", color: TEXT_MUTED }),
            }}
          >
            {i.label}
          </button>
        );
      })}
    </div>
  );
}

export default PillSwitch;
