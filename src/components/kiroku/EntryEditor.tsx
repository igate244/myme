// src/components/kiroku/EntryEditor.tsx — 年表の1件を書く・直す
//
// 種類は2つ：「出来事」（旧ライフログ。関係する人を選べる）と「子どもの成長」（旧・子どもの記録）。
// 保存先は今までと同じ表（lifeLogs / growthLogs）。
import React, { useState } from "react";
import type { GrowthLog, LifeLog } from "../../domain/models";
import type { WorkPhoto } from "../../domain/growth";
import type { Person } from "../../domain/timeline";
import { formatExactAge, getTodayString } from "../../utils/dateUtils";
import {
  modalOverlayStyle,
  modalContentStyle,
  sectionTitleStyle,
  labelStyle,
  inputStyle,
  textareaStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  chipStyle,
  DANGER_COLOR,
  TEXT_MUTED,
} from "../uiStyles";
import LogPhotos from "./LogPhotos";
import { GROWTH_TAGS, LIFE_TAGS } from "./common";

export type EntryDraft =
  | { kind: "life"; item: LifeLog | null; people?: string[] }
  | { kind: "growth"; item: GrowthLog | null; childId?: string };

export type EntrySave =
  | { kind: "life"; id: string | null; date: string; title: string; detail?: string; tags: string[]; people: string[] }
  | { kind: "growth"; id: string | null; childId: string; date: string; content: string; tags: string[]; photos: WorkPhoto[]; createdAt?: number };

type Props = {
  draft: EntryDraft;
  /** 自分＋家族（色つき） */
  people: Array<Person & { color: string }>;
  /** 子どもの成長を書ける人 */
  children: Array<Person & { color: string }>;
  saving: boolean;
  onSave: (value: EntrySave) => void;
  onDelete?: () => void;
  onClose: () => void;
};

const EntryEditor: React.FC<Props> = ({ draft, people, children, saving, onSave, onDelete, onClose }) => {
  const isNew = draft.item === null;
  const kind = draft.kind; // 私の年表と子どもの成長は面が分かれているので、書く途中で切り替えない（2026-12-29）
  const [date, setDate] = useState(draft.item?.date || getTodayString());
  const [title, setTitle] = useState(draft.kind === "life" ? draft.item?.title ?? "" : "");
  const [body, setBody] = useState(draft.kind === "life" ? draft.item?.detail ?? "" : draft.item?.content ?? "");
  const [lifeTags, setLifeTags] = useState<string[]>(draft.kind === "life" ? draft.item?.tags ?? [] : []);
  const [growthTags, setGrowthTags] = useState<string[]>(draft.kind === "growth" ? draft.item?.tags ?? [] : []);
  const [related, setRelated] = useState<string[]>(draft.kind === "life" ? draft.item?.people ?? draft.people ?? ["self"] : ["self"]);
  // ほかのタブの「＋」から来たときは、家族を読み終わる前に開く。えらぶまでは、読み終わった時点の1人目にする
  // （前は空のまま残って、「保存」を押しても何も起きないことがあった）
  const [pickedChild, setChildId] = useState<string>(draft.kind === "growth" ? draft.item?.childId ?? draft.childId ?? "" : "");
  const [photos, setPhotos] = useState<WorkPhoto[]>(draft.kind === "growth" ? draft.item?.photos ?? [] : []);
  const [busy, setBusy] = useState(false);
  const childId = pickedChild || (children[0]?.id ?? "");

  const child = people.find((p) => p.id === childId);
  const age = kind === "growth" && child ? formatExactAge(child.birthDate, date) : "";

  const toggle = (list: string[], set: (v: string[]) => void, id: string): void => set(list.includes(id) ? list.filter((t) => t !== id) : [...list, id]);

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (kind === "life") {
      if (!title.trim()) return;
      onSave({
        kind: "life",
        id: draft.kind === "life" ? draft.item?.id ?? null : null,
        date,
        title: title.trim(),
        detail: body.trim() || undefined,
        tags: lifeTags,
        people: related.length > 0 ? related : ["self"],
      });
    } else {
      if (!body.trim() || !childId || busy) return;
      onSave({
        kind: "growth",
        id: draft.kind === "growth" ? draft.item?.id ?? null : null,
        childId,
        date,
        content: body.trim(),
        tags: growthTags,
        photos,
        createdAt: draft.kind === "growth" ? draft.item?.createdAt : undefined,
      });
    }
  };

  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>{`${kind === "life" ? "出来事" : "子どもの記録"}を${isNew ? "書く" : "直す"}`}</h3>
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {kind === "growth" && (
            <div>
              <label style={labelStyle}>だれの</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {children.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!isNew && c.id !== childId}
                    onClick={() => setChildId(c.id)}
                    style={{ ...chipStyle(childId === c.id, c.color), opacity: !isNew && c.id !== childId ? 0.35 : 1 }}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label style={labelStyle}>
              日付{age && <span style={{ marginLeft: 8, color: TEXT_MUTED, fontWeight: 500 }}>（{child?.name} {age}）</span>}
            </label>
            <input type="date" style={inputStyle} value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>

          {kind === "life" && (
            <div>
              <label style={labelStyle}>出来事</label>
              <input style={{ ...inputStyle, fontWeight: 600 }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：家族で初めてキャンプ" required />
            </div>
          )}

          <div>
            <label style={labelStyle}>{kind === "life" ? "くわしく（なくてもいい）" : "あったこと"}</label>
            <textarea
              style={{ ...textareaStyle, minHeight: 80 }}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={kind === "life" ? "その時どう感じたか、何が変わったか" : "例：ピアノ発表会！"}
              required={kind === "growth"}
            />
          </div>

          {kind === "growth" && (
            <div>
              <label style={labelStyle}>写真・動画（なくてもいい）</label>
              <LogPhotos date={date} photos={photos} onChange={setPhotos} onBusy={setBusy} />
            </div>
          )}

          {kind === "life" && (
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
          )}

          <div>
            <label style={labelStyle}>印</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {(kind === "life" ? LIFE_TAGS : GROWTH_TAGS).map((t) => {
                const list = kind === "life" ? lifeTags : growthTags;
                const set = kind === "life" ? setLifeTags : setGrowthTags;
                return (
                  <button key={t.id} type="button" onClick={() => toggle(list, set, t.id)} style={chipStyle(list.includes(t.id), t.color)}>
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" disabled={saving || busy} style={{ ...primaryButtonStyle, flex: 2 }}>
              {saving ? "保存中…" : busy ? "写真を読んでいる…" : "保存"}
            </button>
            <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
              閉じる
            </button>
          </div>
          {onDelete && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(photos.length > 0 ? "この記録を消しますか？（写真・動画は、ドライブの中には残ります）" : "この記録を消しますか？")) onDelete();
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
