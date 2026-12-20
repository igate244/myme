// src/components/jibun/ThemeEditor.tsx — テーマの「一言で言うと」を直す（下から出る）
import React, { useState } from "react";
import type { SelfTheme } from "../../domain/selfBook";
import { useBackClose } from "../../hooks/useBackClose";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import { modalOverlayStyle, modalContentStyle, textareaStyle, inputStyle, primaryButtonStyle, cardLabelStyle, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, LINE, DANGER_COLOR } from "../uiStyles";

export interface Related {
  label: string;
  items: string[];
  open?: { text: string; onClick: () => void };
}

const ThemeEditor: React.FC<{
  theme: SelfTheme | null; // null は「一言で言うと、自分は」
  summary?: { mine?: string; ai?: string };
  related: Related[];
  isCustom: boolean;
  onSave: (next: { mine?: string; label?: string; icon?: string }) => void;
  onDelete?: () => void;
  onClose: () => void;
}> = ({ theme, summary, related, isCustom, onSave, onDelete, onClose }) => {
  const box = useKeyboardViewport();
  useBackClose(true, onClose);
  const ai = theme ? theme.ai : summary?.ai;
  const [text, setText] = useState((theme ? theme.mine : summary?.mine) ?? "");
  const [label, setLabel] = useState(theme?.label ?? "");
  const [icon, setIcon] = useState(theme?.icon ?? "・");

  return (
    <div style={{ ...modalOverlayStyle, ...box }} onClick={onClose}>
      <div style={{ ...modalContentStyle, display: "flex", flexDirection: "column", gap: 14 }} onClick={(e) => e.stopPropagation()}>
        {theme && isCustom ? (
          <div style={{ display: "flex", gap: 8 }}>
            <input value={icon} onChange={(e) => setIcon(e.target.value.slice(0, 2))} style={{ ...inputStyle, width: 52, textAlign: "center" }} />
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="テーマの名前" style={{ ...inputStyle, flex: 1 }} />
          </div>
        ) : (
          <span style={{ fontSize: "1.05rem", fontWeight: 700 }}>{theme ? `${theme.icon} ${theme.label}` : "一言で言うと、自分は"}</span>
        )}

        <div>
          <span style={cardLabelStyle}>自分の言葉で、一言で言うと</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder={theme ? "パッと聞かれたら、こう答える" : "例：気になったらまず行ってみる人"}
            style={{ ...textareaStyle, minHeight: 80 }}
          />
        </div>

        {ai && (
          <div style={{ border: `1px dashed ${LINE}`, borderRadius: 12, padding: "10px 12px" }}>
            <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>AIが日記から読んだ一言</span>
            <span style={{ display: "block", fontSize: "0.92rem", color: TEXT_SUB, lineHeight: 1.7 }}>{ai}</span>
            {theme?.aiExamples && theme.aiExamples.length > 0 && (
              <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED, marginTop: 4 }}>日記に出てきた：{theme.aiExamples.join("・")}</span>
            )}
            <button type="button" onClick={() => setText(ai)} style={{ background: "transparent", border: "none", color: ACCENT, padding: "6px 0 0", fontSize: "0.82rem" }}>
              これを下書きにして直す
            </button>
          </div>
        )}

        {related.map((r) =>
          r.items.length === 0 && !r.open ? null : (
            <div key={r.label}>
              <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>{r.label}</span>
              {r.items.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {r.items.map((x) => (
                    <span key={x} style={{ fontSize: "0.8rem", color: TEXT_MAIN, border: `1px solid ${LINE}`, borderRadius: 999, padding: "2px 10px", overflowWrap: "anywhere" }}>
                      {x}
                    </span>
                  ))}
                </div>
              )}
              {r.open && (
                <button type="button" onClick={r.open.onClick} style={{ background: "transparent", border: "none", color: ACCENT, padding: "6px 0 0", fontSize: "0.8rem" }}>
                  {r.open.text} ›
                </button>
              )}
            </div>
          ),
        )}

        <button
          type="button"
          onClick={() => onSave({ mine: text.trim() || undefined, label: isCustom ? label.trim() || theme?.label : undefined, icon: isCustom ? icon.trim() || "・" : undefined })}
          style={primaryButtonStyle}
        >
          保存
        </button>
        {onDelete && (
          <button type="button" onClick={onDelete} style={{ background: "transparent", border: "none", color: DANGER_COLOR, fontSize: "0.82rem" }}>
            このテーマを消す
          </button>
        )}
      </div>
    </div>
  );
};

export default ThemeEditor;
