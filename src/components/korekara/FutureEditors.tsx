// src/components/korekara/FutureEditors.tsx — これから（未来の年表）の「やりたいこと」と「手紙」を書くシート
//
// 今までの項目（カテゴリ・チェックリスト・記入日など）は、編集しても消さずにそのまま引き継ぐ。
// くわしい編集（チェックリストなど）は、これからのページ下の「やりたいこと一覧」「手紙の一覧」から。
import React, { useMemo, useState } from "react";
import { ageDate, ageOn } from "../../domain/future";
import type { BucketItem, BucketItemInput, BucketStatus, LegacyItem, LegacyItemInput } from "../../domain/models";
import Field from "../Field";
import PickChip from "../PickChip";
import type { FamilyPerson } from "../kiroku/useFamily";
import {
  modalOverlayStyle,
  modalContentStyle,
  sectionTitleStyle,
  inputStyle,
  textareaStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  labelStyle,
  TEXT_MUTED,
  DANGER_COLOR,
  SECTION_COLORS,
} from "../uiStyles";

const row: React.CSSProperties = { display: "flex", flexWrap: "wrap", gap: 6 };
const gap: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 14 };

const PeoplePicker: React.FC<{ people: FamilyPerson[]; value: string[]; onChange: (v: string[]) => void; label: string }> = ({ people, value, onChange, label }) => (
  <div>
    <span style={labelStyle}>{label}</span>
    <div style={row}>
      {people.map((p) => {
        const on = value.includes(p.id);
        return (
          <PickChip key={p.id} many on={on} onClick={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])}>
            {p.name}
          </PickChip>
        );
      })}
    </div>
  </div>
);

type WhenMode = "none" | "age" | "date";

/** 「いつか／〇〇が〇歳までに／日付」を選ぶ欄 */
const WhenPicker: React.FC<{
  label: string;
  noneLabel: string;
  ageLabel: (name: string, age: number) => string;
  people: FamilyPerson[];
  mode: WhenMode;
  setMode: (m: WhenMode) => void;
  person: string;
  setPerson: (v: string) => void;
  age: number;
  setAge: (v: number) => void;
  date: string;
  setDate: (v: string) => void;
  today: string;
}> = (p) => {
  const withBirth = p.people.filter((x) => x.birthDate);
  const computed = p.mode === "age" ? ageDate(p.person, p.age, p.people) : undefined;
  const nowAge = ageOn(p.people.find((x) => x.id === p.person)?.birthDate, p.today);
  return (
    <div>
      <span style={labelStyle}>{p.label}</span>
      <div style={row}>
        <PickChip on={p.mode === "none"} onClick={() => p.setMode("none")}>
          {p.noneLabel}
        </PickChip>
        {withBirth.length > 0 && (
          <PickChip on={p.mode === "age"} onClick={() => p.setMode("age")}>
            〇〇が〇歳
          </PickChip>
        )}
        <PickChip on={p.mode === "date"} onClick={() => p.setMode("date")}>
          日付で決める
        </PickChip>
      </div>
      {p.mode === "age" && (
        <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <select value={p.person} onChange={(e) => p.setPerson(e.target.value)} style={{ ...inputStyle, width: "auto", flex: "1 1 120px" }}>
            {withBirth.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <span>が</span>
          <input type="number" inputMode="numeric" min={1} max={120} value={p.age} onChange={(e) => p.setAge(Number(e.target.value))} style={{ ...inputStyle, width: 80 }} />
          <span>歳</span>
          <p style={{ width: "100%", margin: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>
            {computed ? `${p.ageLabel(p.people.find((x) => x.id === p.person)?.name ?? "", p.age)}：${computed.replaceAll("-", "/")}` : ""}
            {nowAge !== null ? `（今${nowAge}歳）` : ""}
          </p>
        </div>
      )}
      {p.mode === "date" && <input type="date" value={p.date} onChange={(e) => p.setDate(e.target.value)} style={{ ...inputStyle, marginTop: 10 }} />}
    </div>
  );
};

/** 達成した日の選びかけ。known が false なら「わからない」 */
export type DonePick = { known: boolean; date: string };
/** 残す日付。わからない・空のままなら undefined（今日の日付を勝手に入れない） */
export const pickedDone = (v: DonePick): string | undefined => (v.known && v.date ? v.date : undefined);
/** はじめの形。達成なのに日付の無い記録は「わからない」から、これから達成にするものは今日から */
export const firstDone = (item: BucketItem | null, today: string): DonePick =>
  item?.status === "done" && !item.doneDate ? { known: false, date: "" } : { known: true, date: item?.doneDate ?? today };

/** 「達成した日」：日付を入れる／わからない（2026-12-30 本人「達成した日不明でも達成に登録できるようにしたい」） */
export const DoneDatePicker: React.FC<{ value: DonePick; onChange: (v: DonePick) => void; target?: string }> = ({ value, onChange, target }) => (
  <div>
    <span style={labelStyle}>達成した日{target ? `（目標 ${target.replaceAll("-", "/")}）` : ""}</span>
    <div style={row}>
      <PickChip on={value.known} onClick={() => onChange({ ...value, known: true })}>
        日付を入れる
      </PickChip>
      <PickChip on={!value.known} onClick={() => onChange({ ...value, known: false })}>
        わからない
      </PickChip>
    </div>
    {value.known && <input type="date" aria-label="達成した日" value={value.date} onChange={(e) => onChange({ ...value, date: e.target.value })} style={{ ...inputStyle, marginTop: 10 }} />}
    {value.known && !value.date && <p style={{ margin: "6px 0 0", fontSize: "0.78rem", color: TEXT_MUTED }}>空のままなら「わからない」で残るよ。</p>}
  </div>
);

const Sheet: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => (
  <div style={modalOverlayStyle} onClick={onClose}>
    <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
      <h3 style={sectionTitleStyle}>{title}</h3>
      {children}
    </div>
  </div>
);

const Buttons: React.FC<{ saving: boolean; canSave: boolean; onSave: () => void; onDelete?: () => void; onClose: () => void }> = ({ saving, canSave, onSave, onDelete, onClose }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
    <button type="button" disabled={saving || !canSave} onClick={onSave} style={primaryButtonStyle}>
      {saving ? "保存中…" : "保存する"}
    </button>
    <div style={{ display: "flex", gap: 8 }}>
      <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
        やめる
      </button>
      {onDelete && (
        <button
          type="button"
          onClick={() => {
            if (window.confirm("消していい？元には戻せないよ")) onDelete();
          }}
          style={{ ...secondaryButtonStyle, color: DANGER_COLOR, borderColor: `${DANGER_COLOR}66` }}
        >
          消す
        </button>
      )}
    </div>
  </div>
);

/* --------------------------------------------------------- やりたいこと */

const STATUS: Array<{ id: BucketStatus; label: string }> = [
  { id: "want", label: "やりたい" },
  { id: "doing", label: "やってる" },
  { id: "done", label: "達成" },
];

export const BucketEditor: React.FC<{
  item: BucketItem | null;
  people: FamilyPerson[];
  defaultPeople: string[];
  today: string;
  saving: boolean;
  onSave: (input: BucketItemInput) => void;
  onDelete?: () => void;
  onClose: () => void;
  /** 年表の年の列から足したとき、その年の終わりを期限に入れておく */
  defaultDeadline?: string;
  /** 「年表に追加」：出来事として年表に入れる（2026-12-22） */
  onAddToTimeline?: (v: { date: string; title: string; detail?: string; people: string[] }) => Promise<void>;
}> = ({ item, people, defaultPeople, today, saving, onSave, onDelete, onClose, defaultDeadline, onAddToTimeline }) => {
  const firstChild = useMemo(() => people.find((p) => p.role === "child" && p.birthDate)?.id ?? people.find((p) => p.birthDate)?.id ?? "self", [people]);
  const [title, setTitle] = useState(item?.title ?? "");
  const [who, setWho] = useState<string[]>(item?.people ?? defaultPeople);
  const [mode, setMode] = useState<WhenMode>(item?.target ? "age" : item?.deadline || defaultDeadline ? "date" : "none");
  const [person, setPerson] = useState(item?.target?.person ?? firstChild);
  const [age, setAge] = useState(item?.target?.age ?? 10);
  const [date, setDate] = useState(item?.deadline ?? defaultDeadline ?? "");
  const [status, setStatus] = useState<BucketStatus>(item?.status ?? "want");
  const [detail, setDetail] = useState(item?.detail ?? "");
  // できた日（自分で入れ・直せる。2026-12-22）
  const [done, setDone] = useState<DonePick>(() => firstDone(item, today));
  const doneDate = pickedDone(done);
  // 年表は日付の順に並ぶので、達成した日がわからないものは入れない
  const lineDate = status === "done" ? doneDate : today;
  const [added, setAdded] = useState<"no" | "busy" | "yes" | "error">("no");

  const addToTimeline = async (): Promise<void> => {
    if (!onAddToTimeline || !title.trim() || !lineDate) return;
    setAdded("busy");
    try {
      await onAddToTimeline({ date: lineDate, title: title.trim(), detail: detail.trim() || undefined, people: who.length > 0 ? who : ["self"] });
      setAdded("yes");
    } catch (e) {
      console.error(e);
      setAdded("error");
    }
  };

  const save = (): void => {
    const target = mode === "age" && age > 0 ? { person, age } : undefined;
    const deadline = mode === "age" ? ageDate(person, age, people) ?? item?.deadline : mode === "date" ? date || undefined : undefined;
    onSave({
      title: title.trim(),
      status,
      category: item?.category ?? "other",
      deadline,
      detail: detail.trim() || undefined,
      doneDate: status === "done" ? doneDate : item?.doneDate,
      checklist: item?.checklist ?? [],
      people: who.length > 0 ? who : undefined,
      target,
    });
  };

  return (
    <Sheet title={item ? "やりたいこと" : "やりたいことを足す"} onClose={onClose}>
      <div style={gap}>
        <Field label="やりたいこと" name="bucket-title">
          <input id="bucket-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：家族でキャンプに行く" style={inputStyle} />
        </Field>
        <PeoplePicker label="誰と" people={people} value={who} onChange={setWho} />
        <WhenPicker
          label="いつまでに"
          noneLabel="いつか"
          ageLabel={(n, a) => `${n}が${a}歳になる日`}
          people={people}
          mode={mode}
          setMode={setMode}
          person={person}
          setPerson={setPerson}
          age={age}
          setAge={setAge}
          date={date}
          setDate={setDate}
          today={today}
        />
        <div>
          <span style={labelStyle}>いまの状態</span>
          <div style={row}>
            {STATUS.map((s) => (
              <PickChip key={s.id} on={status === s.id} onClick={() => setStatus(s.id)}>
                {s.label}
              </PickChip>
            ))}
          </div>
        </div>
        {status === "done" && (
          <DoneDatePicker value={done} onChange={setDone} target={mode === "none" ? undefined : (mode === "age" ? ageDate(person, age, people) : date) || "なし"} />
        )}
        <Field label="メモ" name="bucket-detail">
          <textarea id="bucket-detail" value={detail} onChange={(e) => setDetail(e.target.value)} rows={3} style={textareaStyle} />
        </Field>
        {item && onAddToTimeline && !lineDate && <p style={{ margin: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>年表に追加できるのは、日付を入れた時だけ。</p>}
        {item && onAddToTimeline && lineDate && (
          <button
            type="button"
            disabled={added === "busy" || added === "yes" || !title.trim()}
            onClick={() => void addToTimeline()}
            style={{ ...secondaryButtonStyle, width: "100%", color: added === "yes" ? TEXT_MUTED : SECTION_COLORS.bucketList }}
          >
            {added === "busy" ? "年表に入れています…" : added === "yes" ? "年表に入れた ✓" : added === "error" ? "入れられなかった。もう一度" : `年表に追加（${lineDate.replaceAll("-", "/")}の出来事として）`}
          </button>
        )}
        {item && item.checklist.length > 0 && <p style={{ margin: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>チェックリスト（{item.checklist.length}個）はそのまま残るよ。</p>}
        <Buttons saving={saving} canSave={title.trim().length > 0} onSave={save} onDelete={onDelete} onClose={onClose} />
      </div>
    </Sheet>
  );
};

/* -------------------------------------------------------------- 手紙 */

export const LetterEditor: React.FC<{
  item: LegacyItem | null;
  people: FamilyPerson[];
  defaultPeople: string[];
  today: string;
  saving: boolean;
  onSave: (input: LegacyItemInput) => void;
  onDelete?: () => void;
  onClose: () => void;
}> = ({ item, people, defaultPeople, today, saving, onSave, onDelete, onClose }) => {
  const firstChild = useMemo(() => people.find((p) => p.role === "child" && p.birthDate)?.id ?? "self", [people]);
  const [title, setTitle] = useState(item?.title ?? "");
  const [to, setTo] = useState<string[]>(item?.forPeople ?? defaultPeople.filter((x) => x !== "self"));
  const [mode, setMode] = useState<WhenMode>(item?.openDate ? "date" : item ? "none" : "age");
  const [person, setPerson] = useState(to[0] && people.find((p) => p.id === to[0])?.birthDate ? to[0] : firstChild);
  const [age, setAge] = useState(20);
  const [date, setDate] = useState(item?.openDate ?? "");
  const [content, setContent] = useState(item?.content ?? "");

  const save = (): void => {
    const openDate = mode === "age" ? ageDate(person, age, people) : mode === "date" ? date || undefined : undefined;
    const names = to.map((id) => people.find((p) => p.id === id)?.name).filter(Boolean).join("・");
    onSave({
      title: title.trim(),
      content,
      category: item?.category ?? "message",
      forWho: item?.forWho ?? (names || undefined),
      date: item?.date ?? today,
      forPeople: to.length > 0 ? to : undefined,
      openDate,
    });
  };

  return (
    <Sheet title={item ? "手紙" : "未来への手紙を書く"} onClose={onClose}>
      <div style={gap}>
        <PeoplePicker label="だれへ" people={people} value={to} onChange={setTo} />
        <Field label="題" name="letter-title">
          <input id="letter-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：二十歳になったきみへ" style={inputStyle} />
        </Field>
        <WhenPicker
          label="ひらく日"
          noneLabel="決めない"
          ageLabel={(n, a) => `${n}の${a}歳の誕生日`}
          people={people}
          mode={mode}
          setMode={setMode}
          person={person}
          setPerson={setPerson}
          age={age}
          setAge={setAge}
          date={date}
          setDate={setDate}
          today={today}
        />
        <Field label="本文" name="letter-content">
          <textarea id="letter-content" value={content} onChange={(e) => setContent(e.target.value)} rows={8} style={textareaStyle} />
        </Field>
        {item?.forWho && <p style={{ margin: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>前に書いた宛名「{item.forWho}」もそのまま残るよ。</p>}
        <Buttons saving={saving} canSave={title.trim().length > 0} onSave={save} onDelete={onDelete} onClose={onClose} />
      </div>
    </Sheet>
  );
};
