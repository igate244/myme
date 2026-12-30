// src/components/kiroku/EntryEditor.tsx — 私の年表の1件（出来事。旧ライフログ）を書く・直す。関係する人を選べる
//
// 子どもの成長は kiroku/RecordPage（2026-12-30 に、写真も文も1枚の画面にまとめた）。
import React, { useState } from "react";
import type { LifeLog } from "../../domain/models";
import type { Person } from "../../domain/timeline";
import { getTodayString } from "../../utils/dateUtils";
import { DANGER_COLOR, chipStyle, inputStyle, labelStyle, modalContentStyle, modalOverlayStyle, primaryButtonStyle, secondaryButtonStyle, sectionTitleStyle, textareaStyle } from "../uiStyles";
import { LIFE_TAGS } from "./common";

export type EntryDraft = { item: LifeLog | null; people?: string[] };
export type EntrySave = { id: string | null; date: string; title: string; detail?: string; tags: string[]; people: string[] };

type Props = {
  draft: EntryDraft;
  /** 自分＋家族（色つき） */
  people: Array<Person & { color: string }>;
  saving: boolean;
  onSave: (value: EntrySave) => void;
  onDelete?: () => void;
  onClose: () => void;
};

const EntryEditor: React.FC<Props> = ({ draft, people, saving, onSave, onDelete, onClose }) => {
  const { item } = draft;
  const [date, setDate] = useState(item?.date || getTodayString());
  const [title, setTitle] = useState(item?.title ?? "");
  const [body, setBody] = useState(item?.detail ?? "");
  const [tags, setTags] = useState<string[]>(item?.tags ?? []);
  const [related, setRelated] = useState<string[]>(item?.people ?? draft.people ?? ["self"]);

  const toggle = (list: string[], set: (v: string[]) => void, id: string): void => set(list.includes(id) ? list.filter((t) => t !== id) : [...list, id]);
  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({ id: item?.id ?? null, date, title: title.trim(), detail: body.trim() || undefined, tags, people: related.length > 0 ? related : ["self"] });
  };

  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>出来事を{item ? "直す" : "書く"}</h3>
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <label style={labelStyle}>日付</label>
            <input type="date" style={inputStyle} value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div>
            <label style={labelStyle}>出来事</label>
            <input style={{ ...inputStyle, fontWeight: 600 }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：家族で初めてキャンプ" required />
          </div>
          <div>
            <label style={labelStyle}>くわしく（なくてもいい）</label>
            <textarea style={{ ...textareaStyle, minHeight: 80 }} value={body} onChange={(e) => setBody(e.target.value)} placeholder="その時どう感じたか、何が変わったか" />
          </div>
          <div>
            <label style={labelStyle}>関係する人</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {people.map((p) => (
                <button key={p.id} type="button" onClick={() => toggle(related, setRelated, p.id)} style={chipStyle(related.includes(p.id), p.color)}>
                  {p.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label style={labelStyle}>印</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {LIFE_TAGS.map((t) => (
                <button key={t.id} type="button" onClick={() => toggle(tags, setTags, t.id)} style={chipStyle(tags.includes(t.id), t.color)}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" disabled={saving} style={{ ...primaryButtonStyle, flex: 2 }}>
              {saving ? "保存中…" : "保存"}
            </button>
            <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
              閉じる
            </button>
          </div>
          {onDelete && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("この記録を消しますか？")) onDelete();
              }}
              style={{ ...secondaryButtonStyle, color: DANGER_COLOR, borderColor: `${DANGER_COLOR}66` }}
            >
              削除
            </button>
          )}
        </form>
      </div>
    </div>
  );
};

export default EntryEditor;
