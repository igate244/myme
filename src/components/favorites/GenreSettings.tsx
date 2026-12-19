// src/components/favorites/GenreSettings.tsx — 好きなもののジャンルを編集する（名前・アイコン・並び・追加・削除）
//
// 消したジャンルは一覧から消えるだけで、そのジャンルで書いたものは「その他」として残る。
import React, { useState } from "react";
import type { FavoriteGenre } from "../../domain/models";
import { newId } from "../../utils/id";
import {
  modalOverlayStyle,
  modalContentStyle,
  sectionTitleStyle,
  inputStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  DANGER_COLOR,
  LINE,
  TEXT_MUTED,
  TEXT_SUB,
} from "../uiStyles";

type Props = {
  genres: FavoriteGenre[];
  /** ジャンルごとに書いてある数 */
  counts: Map<string, number>;
  onSave: (next: FavoriteGenre[]) => Promise<void>;
  onClose: () => void;
};

const smallBtn: React.CSSProperties = {
  background: "transparent",
  border: "none",
  color: TEXT_MUTED,
  fontSize: "0.95rem",
  padding: "6px 4px",
  lineHeight: 1,
};

const GenreSettings: React.FC<Props> = ({ genres, counts, onSave, onClose }) => {
  const [list, setList] = useState<FavoriteGenre[]>(genres);
  const [newLabel, setNewLabel] = useState("");
  const [newIcon, setNewIcon] = useState("");
  const [saving, setSaving] = useState(false);

  const update = (id: string, patch: Partial<FavoriteGenre>): void =>
    setList((prev) => prev.map((g) => (g.id === id ? { ...g, ...patch } : g)));

  const move = (index: number, delta: number): void =>
    setList((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const removeGenre = (genre: FavoriteGenre): void => {
    const n = counts.get(genre.id) ?? 0;
    const message =
      n > 0 ? `「${genre.label}」を消しますか？\n書いてある${n}件は消えずに「その他」に入ります。` : `「${genre.label}」を消しますか？`;
    if (window.confirm(message)) setList((prev) => prev.filter((g) => g.id !== genre.id));
  };

  const add = (): void => {
    const label = newLabel.trim();
    if (!label) return;
    setList((prev) => [...prev, { id: `g-${newId().slice(0, 8)}`, label, icon: newIcon.trim() || "・" }]);
    setNewLabel("");
    setNewIcon("");
  };

  const save = async (): Promise<void> => {
    const cleaned = list.map((g) => ({
      ...g,
      label: g.label.trim() || genres.find((o) => o.id === g.id)?.label || "ジャンル",
      icon: g.icon.trim() || "・",
    }));
    setSaving(true);
    try {
      await onSave(cleaned);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>ジャンルを編集</h3>
        <p style={{ color: TEXT_MUTED, fontSize: "0.8rem", marginTop: -6, lineHeight: 1.7 }}>
          左の枠は絵文字。名前はそのまま書き換えられる。
        </p>

        <div style={{ borderTop: `1px solid ${LINE}` }}>
          {list.map((genre, index) => (
            <div key={genre.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 0", borderBottom: `1px solid ${LINE}` }}>
              <input
                style={{ ...inputStyle, width: 46, flexShrink: 0, padding: "9px 4px", textAlign: "center" }}
                value={genre.icon}
                onChange={(e) => update(genre.id, { icon: e.target.value })}
                aria-label="アイコン"
              />
              <input
                style={{ ...inputStyle, flex: 1, minWidth: 0, padding: "9px 10px" }}
                value={genre.label}
                onChange={(e) => update(genre.id, { label: e.target.value })}
              />
              <span style={{ fontSize: "0.72rem", color: TEXT_MUTED, minWidth: 18, textAlign: "right" }}>{counts.get(genre.id) ?? 0}</span>
              <button type="button" onClick={() => move(index, -1)} disabled={index === 0} style={smallBtn} aria-label="上へ">
                ↑
              </button>
              <button type="button" onClick={() => move(index, 1)} disabled={index === list.length - 1} style={smallBtn} aria-label="下へ">
                ↓
              </button>
              <button type="button" onClick={() => removeGenre(genre)} style={{ ...smallBtn, color: DANGER_COLOR, fontSize: "0.8rem" }}>
                消す
              </button>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", gap: 6, margin: "14px 0 18px" }}>
          <input
            style={{ ...inputStyle, width: 46, flexShrink: 0, padding: "12px 4px", textAlign: "center" }}
            value={newIcon}
            onChange={(e) => setNewIcon(e.target.value)}
            placeholder="🎮"
            aria-label="新しいジャンルのアイコン"
          />
          <input
            style={{ ...inputStyle, flex: 1, minWidth: 0 }}
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="新しいジャンル（例：ゲーム）"
          />
          <button type="button" onClick={add} disabled={!newLabel.trim()} style={{ ...secondaryButtonStyle, flexShrink: 0, color: TEXT_SUB }}>
            足す
          </button>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={() => void save()} disabled={saving} style={{ ...primaryButtonStyle, flex: 2 }}>
            {saving ? "保存中…" : "保存"}
          </button>
          <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};

export default GenreSettings;
