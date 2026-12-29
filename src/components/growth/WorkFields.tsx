// src/components/growth/WorkFields.tsx — 作品の「だれの・いつの・種類」を選ぶ段（入れるときと直すときで同じ）
import React from "react";
import { WORK_KINDS, gradeChoices, nendoOf, type WorkKind } from "../../domain/growth";
import { getTodayString } from "../../utils/dateUtils";
import type { GrowthChild } from "./growthParts";
import { TEXT_MUTED, chipStyle, inputStyle } from "../uiStyles";

/** いつの：撮った日（入れるときだけ）・日付・学年だけ */
export type When = { mode: "shot" } | { mode: "date"; date: string } | { mode: "grade"; nendo: number };

export interface Fields {
  childId: string | null;
  when: When | null;
  /** いくつでも。えらんでいなければ null */
  kinds: WorkKind[] | null;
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

const WorkFields: React.FC<{ value: Fields; children: GrowthChild[]; onChange: (next: Partial<Fields>) => void; /** 撮った日を選べる（入れるとき） */ shot?: boolean }> = ({ value, children, onChange, shot }) => {
  const today = getTodayString();
  const child = children.find((c) => c.id === value.childId);
  const w = value.when;
  const grades = gradeChoices(child?.birthDate, today);
  /** 最後の1つは外さない（種類の無い作品を作らない） */
  const toggle = (k: WorkKind): void => {
    const cur = value.kinds ?? [];
    const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
    if (next.length > 0) onChange({ kinds: next });
  };
  const pickChild = (c: GrowthChild): void => {
    // 学年で付けているときに、まだ生まれていない年度の子に変えたら、いちばん近い年度に直す
    const list = gradeChoices(c.birthDate, today);
    const first = list[list.length - 1].nendo;
    onChange({ childId: c.id, ...(w?.mode === "grade" && w.nendo < first ? { when: { mode: "grade", nendo: first } as When } : {}) });
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
      <Row label="だれの">
        <div style={chips}>
          {children.map((c) => (
            <Chip key={c.id} on={value.childId === c.id} onClick={() => pickChild(c)}>
              {c.name}
            </Chip>
          ))}
        </div>
      </Row>
      <Row label="いつの">
        <div style={chips}>
          {shot && (
            <Chip on={w?.mode === "shot"} onClick={() => onChange({ when: { mode: "shot" } })}>
              撮った日
            </Chip>
          )}
          <Chip on={w?.mode === "grade"} onClick={() => onChange({ when: { mode: "grade", nendo: w?.mode === "date" ? (nendoOf(w.date) ?? grades[0].nendo) : grades[0].nendo } })}>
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
      <Row label="種類">
        <div style={chips}>
          {WORK_KINDS.map((k) => (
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
