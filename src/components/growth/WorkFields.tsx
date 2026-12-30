// src/components/growth/WorkFields.tsx — 作品の「だれの・いつの・印」を選ぶ段（何点かまとめて直すときと、家族用のアプリで直すとき）
import React from "react";
import { WORK_KINDS, gradeChoicesOf, nendoOf, toggleKid } from "../../domain/growth";
import { getTodayString } from "../../utils/dateUtils";
import type { GrowthChild } from "./growthParts";
import { TEXT_MUTED, chipStyle, inputStyle } from "../uiStyles";

/** いつの：撮った日（新しく残すときだけ）・日付・学年だけ */
export type When = { mode: "shot" } | { mode: "date"; date: string } | { mode: "grade"; nendo: number };

export interface Fields {
  /** だれの。何人でも。何点かでちがっていれば null */
  kids: string[] | null;
  when: When | null;
  /** 印。いくつでも。えらんでいなければ null */
  kinds: string[] | null;
}

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div style={{ display: "flex", gap: 8, alignItems: "flex-start", minWidth: 0 }}>
    <span style={{ width: "3.2rem", flexShrink: 0, fontSize: "0.76rem", color: TEXT_MUTED, paddingTop: 8 }}>{label}</span>
    <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
  </div>
);

const chips: React.CSSProperties = { display: "flex", flexWrap: "wrap", gap: 6 };
const Chip: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, onClick, children }) => (
  <button type="button" aria-pressed={on} onClick={onClick} style={{ ...chipStyle(on), padding: "7px 13px", fontSize: "0.82rem", flexShrink: 0 }}>
    {children}
  </button>
);

const WorkFields: React.FC<{ value: Fields; children: GrowthChild[]; onChange: (next: Partial<Fields>) => void; /** 選べる印。無ければ作品の種類だけ */ marks?: Array<{ id: string; label: string }>; /** 「いつの」と印のあいだに置くもの（ひとこと） */ middle?: React.ReactNode }> = ({ value, children, onChange, marks = WORK_KINDS, middle }) => {
  const today = getTodayString();
  const birthsOf = (ids: string[]): Array<string | undefined> => children.filter((c) => ids.includes(c.id)).map((c) => c.birthDate);
  const w = value.when;
  const grades = gradeChoicesOf(birthsOf(value.kids ?? []), today);
  const now = nendoOf(today) ?? 0;
  /** 最後の1つは外さない */
  const toggle = (k: string): void => {
    const cur = value.kinds ?? [];
    const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
    if (next.length > 0) onChange({ kinds: next });
  };
  const pickChild = (c: GrowthChild): void => {
    const kids = toggleKid(value.kids ?? [], c.id, children.map((x) => x.id));
    // 学年で付けているときに、まだ生まれていない年度の子に変えたら、いちばん近い年度に直す
    const first = gradeChoicesOf(birthsOf(kids), today).at(-1)?.nendo ?? nendoOf(today) ?? 0;
    onChange({ kids, ...(w?.mode === "grade" && w.nendo < first ? { when: { mode: "grade", nendo: first } as When } : {}) });
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
      <Row label="だれの">
        <div style={chips}>
          {children.map((c) => (
            <Chip key={c.id} on={value.kids?.includes(c.id) ?? false} onClick={() => pickChild(c)}>
              {c.name}
            </Chip>
          ))}
        </div>
      </Row>
      <Row label="いつの">
        <div style={chips}>
          <Chip on={w?.mode === "grade"} onClick={() => onChange({ when: { mode: "grade", nendo: w?.mode === "date" ? (nendoOf(w.date) ?? now) : now } })}>
            学年
          </Chip>
          <Chip on={w?.mode === "date"} onClick={() => w?.mode !== "date" && onChange({ when: { mode: "date", date: today } })}>
            日付
          </Chip>
        </div>
        {w?.mode === "grade" && (
          <div style={{ ...chips, marginTop: 7 }}>
            {grades.map((g) => (
              <Chip key={g.nendo} on={w.nendo === g.nendo} onClick={() => onChange({ when: { mode: "grade", nendo: g.nendo } })}>
                {g.label}
              </Chip>
            ))}
          </div>
        )}
        {w?.mode === "date" && (
          <input
            type="date"
            aria-label="作った日"
            max={today}
            value={w.date}
            onChange={(e) => e.target.value && onChange({ when: { mode: "date", date: e.target.value } })}
            style={{ ...inputStyle, marginTop: 7, padding: "9px 12px", fontSize: "0.92rem" }}
          />
        )}
      </Row>
      {middle}
      <Row label={marks === WORK_KINDS ? "種類" : "印"}>
        <div style={chips}>
          {marks.map((k) => (
            <Chip key={k.id} on={value.kinds?.includes(k.id) ?? false} onClick={() => toggle(k.id)}>
              {k.label}
            </Chip>
          ))}
          <span style={{ alignSelf: "center", fontSize: "0.72rem", color: TEXT_MUTED, marginLeft: 2 }}>いくつでも</span>
        </div>
      </Row>
    </div>
  );
};

export default WorkFields;
