// src/components/kiroku/RecordFields.tsx — 残す画面の下の段：だれの・いつ・印（2026-12-30）
import React, { useState } from "react";
import { MARKS, gradeChoicesOf, markLabel, nendoOf, toggleKid } from "../../domain/growth";
import { getTodayString, parseLocalDate, shiftDays, toDateString } from "../../utils/dateUtils";
import type { When } from "../growth/WorkFields";
import { ageText, childOf, dayText, whoText, type GrowthChild } from "../growth/growthParts";
import { LINE, SURFACE_2, TEXT_MUTED, TEXT_SUB, chipStyle, glass, soft } from "../uiStyles";

const chip: React.CSSProperties = { padding: "8px 13px", minHeight: 34, fontSize: "0.84rem", flexShrink: 0 };
const wrap: React.CSSProperties = { display: "flex", flexWrap: "wrap", gap: 7, minWidth: 0 };
const note: React.CSSProperties = { display: "block", margin: "7px 2px 0", fontSize: "0.75rem", lineHeight: 1.5, color: TEXT_MUTED, overflowWrap: "anywhere" };

export const Chip: React.FC<{ on: boolean; color?: string; label?: string; onClick: () => void; children: React.ReactNode }> = ({ on, color, label, onClick, children }) => (
  <button type="button" aria-pressed={on} aria-label={label} onClick={onClick} style={{ ...chipStyle(on, color), ...chip }}>
    {children}
  </button>
);

/** だれの。印と同じで、何人でも。もう一度押すと外れる。一覧から外した子の記録も、そのまま直せる */
export const Kids: React.FC<{ value: string[]; children: GrowthChild[]; onChange: (ids: string[]) => void }> = ({ value, children, onChange }) => {
  const list = [...value.filter((id) => !children.some((c) => c.id === id)).map((id) => childOf(children, id)), ...children];
  return (
    <div role="group" aria-label="だれの" style={wrap}>
      {list.map((c) => (
        <Chip key={c.id} on={value.includes(c.id)} color={c.color} onClick={() => onChange(toggleKid(value, c.id, children.map((x) => x.id)))}>
          {c.name}
        </Chip>
      ))}
    </div>
  );
};

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
/** 「12月20日（日）」。今年でなければ年も */
export const dateText = (date: string): string => {
  const d = parseLocalDate(date);
  return d ? `${date.slice(0, 4) === getTodayString().slice(0, 4) ? "" : `${date.slice(0, 4)}年`}${dayText(date)}（${WEEK[d.getDay()]}）` : "";
};

const CalendarIcon: React.FC = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true" style={{ flexShrink: 0 }}>
    <rect x="2" y="3" width="12" height="11" rx="2" />
    <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />
  </svg>
);

/** shot：写真の日（1つに残すとき）。each は1枚ずつ残すとき */
const WhenRow: React.FC<{ value: When | null; shot: string | null; each: boolean; kids: GrowthChild[]; onChange: (w: When) => void }> = ({ value, shot, each, kids, onChange }) => {
  const today = getTodayString();
  const yesterday = toDateString(shiftDays(new Date(), -1));
  const date = value?.mode === "date" ? value.date : value?.mode === "shot" ? shot : null;
  const plain = value?.mode === "shot" || (value?.mode === "date" && (value.date === today || (!shot && value.date === yesterday)));
  const [open, setOpen] = useState(false);
  const grades = gradeChoicesOf(kids.map((c) => c.birthDate), today);
  const when = value?.mode === "grade" ? value : null;
  const text =
    value === null
      ? "写真によってちがう"
      : value.mode === "shot" && each
        ? "1枚ずつ、撮った日で入るよ"
        : [date ? dateText(date) : "日付は分からない", kids.length > 0 && (date || when) ? (kids.length > 1 ? whoText(kids, date ? { date } : {}, when?.nendo ?? null) : `${kids[0].name} ${ageText(kids[0], date ? { date } : {}, when?.nendo ?? null)}`) : ""].filter(Boolean).join("・");
  return (
    <>
      <div role="group" aria-label="いつ" style={wrap}>
        {shot && (
          <Chip on={value?.mode === "shot"} onClick={() => (setOpen(false), onChange({ mode: "shot" }))}>
            写真の日
          </Chip>
        )}
        <Chip on={value?.mode === "date" && value.date === today} onClick={() => (setOpen(false), onChange({ mode: "date", date: today }))}>
          今日
        </Chip>
        {!shot && (
          <Chip on={value?.mode === "date" && value.date === yesterday} onClick={() => (setOpen(false), onChange({ mode: "date", date: yesterday }))}>
            きのう
          </Chip>
        )}
        <button type="button" aria-expanded={open} aria-pressed={value !== null && !plain} onClick={() => setOpen((v) => !v)} style={{ ...chipStyle(value !== null && !plain), ...chip, display: "inline-flex", alignItems: "center", gap: 5 }}>
          <CalendarIcon />
          ほか
        </button>
      </div>
      <span style={note}>{text}</span>
      {open && (
        <div style={{ marginTop: 10, padding: "11px 12px 12px", borderRadius: 14, background: SURFACE_2 }}>
          <label style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", gap: 7, ...soft, borderRadius: 999, padding: "9px 14px", fontSize: "0.86rem", overflow: "hidden" }}>
            <CalendarIcon />
            暦で日付をえらぶ
            <input
              type="date"
              aria-label="日付"
              value={date ?? ""}
              onChange={(e) => e.target.value && onChange({ mode: "date", date: e.target.value })}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker();
                } catch {
                  /* 古いブラウザは、そのまま開く */
                }
              }}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, border: "none", padding: 0, margin: 0 }}
            />
          </label>
          <span style={{ ...note, margin: "12px 2px 7px" }}>日付が分からないときは、学年だけ</span>
          <div role="group" aria-label="学年" style={wrap}>
            {grades.map((g) => (
              <Chip key={g.nendo} on={when?.nendo === g.nendo} onClick={() => onChange({ mode: "grade", nendo: g.nendo })}>
                {g.label}
              </Chip>
            ))}
          </div>
        </div>
      )}
    </>
  );
};

const Row: React.FC<{ label: string; first?: boolean; children: React.ReactNode }> = ({ label, first, children }) => (
  <div style={{ display: "flex", gap: 6, alignItems: "flex-start", minWidth: 0, padding: "11px 0", borderTop: first ? "none" : `1px solid ${LINE}` }}>
    <span style={{ width: "3rem", flexShrink: 0, fontSize: "0.77rem", color: TEXT_MUTED, paddingTop: 8 }}>{label}</span>
    <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
  </div>
);

type Props = {
  children: GrowthChild[];
  /** だれの。1枚ずつちがうときと、まだのときは空 */
  kids: string[];
  when: When | null;
  shot: string | null;
  each: boolean;
  marks: string[];
  /** 言葉から先に付けた印のわけ */
  why: string | null;
  onKids: (ids: string[]) => void;
  onWhen: (w: When) => void;
  onMarks: (list: string[]) => void;
};

const RecordFields: React.FC<Props> = ({ children, kids, when, shot, each, marks, why, onKids, onWhen, onMarks }) => {
  const chosen = children.filter((c) => kids.includes(c.id));
  const today = getTodayString();
  const pickKids = (ids: string[]): void => {
    onKids(ids);
    // 学年で付けているときに、まだ生まれていない年度の子に変えたら、いちばん近い年度に直す
    const first = gradeChoicesOf(children.filter((c) => ids.includes(c.id)).map((c) => c.birthDate), today).at(-1)?.nendo ?? nendoOf(today) ?? 0;
    if (when?.mode === "grade" && when.nendo < first) onWhen({ mode: "grade", nendo: first });
  };
  // 前からの記録に付いている印（その他など）も、外せるように出す
  const all = [...MARKS.map((m) => m.id), ...marks.filter((id) => !MARKS.some((m) => m.id === id))];
  return (
    <section aria-label="だれの・いつ・印" style={{ ...glass, borderRadius: 20, padding: "2px 14px", color: TEXT_SUB }}>
      <Row label="だれの" first>
        <Kids value={kids} children={children} onChange={pickKids} />
      </Row>
      <Row label="いつ">
        <WhenRow value={when} shot={shot} each={each} kids={chosen} onChange={onWhen} />
      </Row>
      <Row label="印">
        <div role="group" aria-label="印" style={wrap}>
          {all.map((id) => (
            <Chip key={id} on={marks.includes(id)} onClick={() => onMarks(marks.includes(id) ? marks.filter((x) => x !== id) : [...marks, id])}>
              {markLabel(id)}
            </Chip>
          ))}
        </div>
        {why && <span style={note}>{why}</span>}
      </Row>
    </section>
  );
};

export default RecordFields;
