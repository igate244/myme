// src/family/WritePage.tsx — 写真なしの、文だけの記録を書く・直す（2026-12-31 本人「普通の記録を残せない！」）
//
// 欄は MYME の残す画面と同じ（題とくわしく・だれの・いつ・印）。残した記録は、MYME の「子どもの成長」にもそのまま出る。
// 書けるのは本人だけ（決めているのは functions/family.js の mayWrite。ここは見せ方だけ）。
import React, { useRef, useState } from "react";
import FullPage from "../components/FullPage";
import TitleBody from "../components/growth/TitleBody";
import type { When } from "../components/growth/WorkFields";
import type { GrowthChild } from "../components/growth/growthParts";
import RecordFields from "../components/kiroku/RecordFields";
import { LINE_2, SURFACE_2, TEXT_MUTED, errorTextStyle } from "../components/uiStyles";
import { guessMark, kidFields, kidsOf, kindsLabel } from "../domain/growth";
import type { GrowthLog } from "../domain/models";
import { useBackClose } from "../hooks/useBackClose";
import { useKeyboardViewport } from "../hooks/useKeyboardViewport";
import { getTodayString } from "../utils/dateUtils";
import { newId } from "../utils/id";
import { setKv } from "./local";
import { bigButton } from "./ui";

/** 書きかけ。閉じても、次に「書く」を押すと続きから（ログアウトで消える） */
export interface TextDraft {
  id: string;
  kids: string[];
  when: When | null;
  /** 触っていなければ null（言葉から付ける） */
  marks: string[] | null;
  title: string;
  body: string;
}
export const TEXT_DRAFT = "textDraft";
export const blankText = (childId: string | null, children: GrowthChild[]): TextDraft => ({ id: newId(), kids: childId ? [childId] : children.length === 1 ? [children[0].id] : [], when: null, marks: null, title: "", body: "" });
export const textOf = (g: GrowthLog): TextDraft => {
  const [title, ...rest] = g.content.trim().split("\n");
  return { id: g.id, kids: kidsOf(g), when: g.date ? { mode: "date", date: g.date } : g.nendo !== undefined ? { mode: "grade", nendo: g.nendo } : null, marks: [...(g.tags as string[])], title, body: rest.join("\n") };
};
const written = (d: TextDraft): boolean => Boolean(d.title.trim() || d.body.trim());

type Props = {
  children: GrowthChild[];
  start: TextDraft;
  /** 前からある記録を直す */
  edit?: boolean;
  /** サーバーに残す。だめなら false */
  onSave: (id: string, body: unknown) => Promise<boolean>;
  onDelete?: () => Promise<boolean>;
  onClose: () => void;
};

const WritePage: React.FC<Props> = ({ children, start, edit = false, onSave, onDelete, onClose }) => {
  const box = useKeyboardViewport();
  const [d, setD] = useState(start);
  const [resumed, setResumed] = useState(!edit && written(start));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(d);
  const change = (next: Partial<TextDraft>): void => {
    latest.current = { ...latest.current, ...next };
    setD(latest.current);
    if (!edit) void setKv(TEXT_DRAFT, written(latest.current) ? latest.current : null);
  };
  const close = (): boolean => {
    if (saving || (edit && d !== start && !window.confirm("直した所は、まだ残していないよ。やめる？"))) return false;
    onClose();
    return true;
  };
  const [guard, setGuard] = useState(0);

  const text = [d.title.trim(), d.body.trim()].filter(Boolean).join("\n");
  const when: When = d.when ?? { mode: "date", date: getTodayString() };
  const guess = d.marks === null ? guessMark(text) : null;
  const marks = d.marks ?? (guess ? [guess.id] : []);
  const lack = !text ? "文を書くと残せるよ" : d.kids.length === 0 ? "だれのか選ぶと残せるよ" : when.mode === "date" && when.date > getTodayString() ? "先の日付では残せないよ" : null;

  const run = async (job: () => Promise<boolean>, fail: string): Promise<void> => {
    setSaving(true);
    setError(null);
    if (await job()) {
      if (!edit) await setKv(TEXT_DRAFT, null);
      onClose();
      return;
    }
    setSaving(false);
    setError(fail);
  };
  const save = (): Promise<void> =>
    run(
      () => onSave(d.id, { id: d.id, ...kidFields(d.kids), childIds: d.kids, ...(when.mode === "grade" ? { nendo: when.nendo } : when.mode === "date" ? { date: when.date } : {}), tags: marks, content: text }),
      "残せなかった。書いたものはこのままだから、電波のいい所でもう一度押してみてね",
    );

  const label = edit ? "記録を直す" : "記録を書く";
  const link: React.CSSProperties = { background: "none", border: "none", color: TEXT_MUTED, fontSize: "0.86rem", padding: "10px 4px", whiteSpace: "nowrap" };
  return (
    <>
      <BackGuard key={guard} onBack={() => { if (!close()) setGuard((n) => n + 1); }} />
      <FullPage
        label={label}
        fill
        box={box}
        bodyProps={{ style: { paddingBottom: 4 } }}
        header={
          <>
            <button type="button" aria-label="閉じる" onClick={() => void close()} style={{ background: SURFACE_2, border: "none", color: "inherit", width: 44, height: 44, borderRadius: 999, flexShrink: 0 }}>
              ✕
            </button>
            <h1 style={{ flex: 1, minWidth: 0, margin: 0, fontSize: "1.1rem", fontWeight: 600 }}>{label}</h1>
            {onDelete && (
              <button type="button" disabled={saving} onClick={() => { if (window.confirm("この記録を消す？ほかのみんなの画面と、MYME からも消えるよ")) void run(onDelete, "消せなかった。電波のいい所で、もう一度やってみてね"); }} style={link}>
                消す
              </button>
            )}
            {resumed && (
              <button type="button" disabled={saving} onClick={() => { latest.current = blankText(null, children); setD(latest.current); setResumed(false); void setKv(TEXT_DRAFT, null); }} style={link}>
                消してはじめから
              </button>
            )}
          </>
        }
        footer={
          <>
            {error && <p role="alert" style={{ ...errorTextStyle, margin: "0 0 10px", textAlign: "center" }}>{error}</p>}
            <button type="button" onClick={() => void save()} disabled={lack !== null || saving} style={{ ...bigButton, ...(lack ? { background: "#24211d", color: TEXT_MUTED, border: `1px solid ${LINE_2}` } : {}) }}>
              {saving ? "残している…" : (lack ?? "残す")}
            </button>
          </>
        }
      >
        <TitleBody title={d.title} body={d.body} hint="1行目が題になるよ" onChange={change} />
        <RecordFields
          children={children}
          kids={d.kids}
          when={when}
          shot={null}
          each={false}
          marks={marks}
          why={guess ? `${guess.word ? `「${guess.word}」` : "言葉"}から、${kindsLabel([guess.id])}を付けておいたよ` : null}
          onKids={(kids) => change({ kids })}
          onWhen={(next) => change({ when: next })}
          onMarks={(next) => change({ marks: next })}
        />
      </FullPage>
    </>
  );
};

/** 戻るボタンを1回受け取る。やめなかったときは、key を変えて置き直す */
const BackGuard: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  useBackClose(true, onBack);
  return null;
};

export default WritePage;
