// src/components/growth/WorkEditor.tsx — 入れた作品を直す（家族用のアプリでは1点、MYME では何点かまとめて。MYME の1点は kiroku/RecordPage）。まとめて直すときは、変えた所だけが変わる
import React, { useState } from "react";
import { kidFields, kidsOf, kindFields, kindsOf, type Work } from "../../domain/growth";
import WorkFields, { type Fields, type When } from "./WorkFields";
import type { GrowthChild } from "./growthParts";
import { DANGER_COLOR, LINE_2, TEXT_MUTED, errorTextStyle, labelStyle, modalContentStyle, modalOverlayStyle, primaryButtonStyle, secondaryButtonStyle, sectionTitleStyle, textareaStyle } from "../uiStyles";

const whenOf = (w: Work): When | null => (w.date ? { mode: "date", date: w.date } : w.nendo !== undefined ? { mode: "grade", nendo: w.nendo } : null);
const same = <T,>(list: T[]): T | null => (list.every((x) => JSON.stringify(x) === JSON.stringify(list[0])) ? list[0] : null);

/** 変えた所を1点に当てる（日付を付けたら年度は消す、その逆も） */
const applyTo = (w: Work, f: Partial<Fields>, note?: string): Work => {
  const { date: _d, nendo: _n, note: _t, kind: _k, kinds: _ks, marks: _m, childId: _c, childIds: _cs, ...rest } = w;
  const when = f.when ?? whenOf(w);
  const text = note === undefined ? w.note : note.trim();
  return {
    ...rest,
    ...kidFields(f.kids?.length ? f.kids : kidsOf(w)),
    ...kindFields(f.kinds ?? kindsOf(w)),
    ...(when?.mode === "date" ? { date: when.date } : when?.mode === "grade" ? { nendo: when.nendo } : {}),
    ...(text ? { note: text } : {}),
  };
};

type Props = {
  works: Work[];
  children: GrowthChild[];
  saving: boolean;
  error: string | null;
  onSave: (change: (w: Work) => Work) => void;
  onDelete?: () => void;
  /** 消す前の確かめに添えること */
  deleteNote?: string;
  /** 選べる印。無ければ作品の種類だけ */
  marks?: Array<{ id: string; label: string }>;
  onClose: () => void;
};

const WorkEditor: React.FC<Props> = ({ works, children, saving, error, onSave, onDelete, deleteNote = "写真は、ドライブの中には残るよ", marks, onClose }) => {
  const one = works.length === 1 ? works[0] : null;
  const [changed, setChanged] = useState<Partial<Fields>>({});
  const [note, setNote] = useState(one?.note ?? "");
  const now: Fields = { kids: same(works.map(kidsOf)), when: same(works.map(whenOf)), kinds: same(works.map(kindsOf)), ...changed };
  /** 全部外したまま（1人は要る） */
  const nobody = now.kids?.length === 0;
  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>{one ? "作品を直す" : `${works.length}点をまとめて直す`}</h3>
        {!one && <p style={{ margin: "-6px 0 14px", fontSize: "0.8rem", color: TEXT_MUTED }}>えらんだ所だけが変わるよ</p>}
        <WorkFields value={now} children={children} onChange={(n) => setChanged((c) => ({ ...c, ...n }))} marks={marks} middle={one && (
          <label style={{ ...labelStyle, display: "block", margin: "3px 0" }}>
            ひとこと（子どもの言葉など。なくてもいい）
            <textarea value={note} onChange={(e) => setNote(e.target.value)} style={{ ...textareaStyle, minHeight: 84, marginTop: 6, fontWeight: 400 }} />
          </label>
        )} />
        {error && <p style={errorTextStyle}>{error}</p>}
        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          <button type="button" disabled={saving || nobody} onClick={() => onSave((w) => applyTo(w, changed, one ? note : undefined))} style={{ ...primaryButtonStyle, flex: 2 }}>
            {saving ? "保存中…" : nobody ? "だれのか選んでね" : "保存"}
          </button>
          <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
            閉じる
          </button>
        </div>
        {one && onDelete && (
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              if (window.confirm(`この作品を消す？（${deleteNote}）`)) onDelete();
            }}
            style={{ ...secondaryButtonStyle, width: "100%", marginTop: 10, color: DANGER_COLOR, borderColor: LINE_2 }}
          >
            消す
          </button>
        )}
      </div>
    </div>
  );
};

export default WorkEditor;
