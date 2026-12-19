// src/components/kiroku/MembersSheet.tsx — 家族（年表の目線に出る人）と、毎年くる日の設定
//
// 人を一覧から外しても、その人の記録は消さない（「家族全員」には残る）。
// 人物名鑑（今は画面なし）に入っている人は、そこから名前と誕生日を持ってこられる。
import React, { useEffect, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { AnnualEvent, Companion, FamilyMember, FamilyRole } from "../../domain/models";
import { newId } from "../../utils/id";
import { formatExactAge } from "../../utils/dateUtils";
import {
  modalOverlayStyle,
  modalContentStyle,
  sectionTitleStyle,
  labelStyle,
  inputStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  chipStyle,
  DANGER_COLOR,
  LINE,
  TEXT_MUTED,
  TEXT_SUB,
} from "../uiStyles";

type Props = {
  members: FamilyMember[];
  events: AnnualEvent[];
  /** 自分＋家族（毎年の日の「関係する人」に使う） */
  people: Array<{ id: string; name: string; color: string }>;
  onSave: (member: FamilyMember) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSaveEvents: (events: AnnualEvent[]) => Promise<void>;
  onClose: () => void;
};

const ROLES: Array<{ id: FamilyRole; label: string }> = [
  { id: "partner", label: "パートナー" },
  { id: "child", label: "子ども" },
  { id: "other", label: "ほか" },
];

const roleLabel = (r?: FamilyRole): string => ROLES.find((x) => x.id === (r ?? "child"))?.label ?? "子ども";

const rowStyle: React.CSSProperties = {
  display: "flex",
  width: "100%",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 8,
  padding: "12px 2px",
  background: "transparent",
  border: "none",
  borderBottom: `1px solid ${LINE}`,
  color: "inherit",
  textAlign: "left",
};

const MembersSheet: React.FC<Props> = ({ members, events, people, onSave, onDelete, onSaveEvents, onClose }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const [tab, setTab] = useState<"family" | "annual">("family");
  const [editing, setEditing] = useState<FamilyMember | null>(null);
  const [name, setName] = useState("");
  const [birth, setBirth] = useState("");
  const [role, setRole] = useState<FamilyRole>("child");
  const [busy, setBusy] = useState(false);
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [showCompanions, setShowCompanions] = useState(false);

  const [editingEvent, setEditingEvent] = useState<AnnualEvent | null>(null);
  const [evLabel, setEvLabel] = useState("");
  const [evDate, setEvDate] = useState("");
  const [evYearKnown, setEvYearKnown] = useState(true);
  const [evPeople, setEvPeople] = useState<string[]>([]);

  useEffect(() => {
    if (!user) return;
    void store
      .getCompanions(user.uid)
      .then((list) => setCompanions(list.filter((c) => c.name)))
      .catch(() => setCompanions([]));
  }, [user, store]);

  const startEdit = (m: FamilyMember | null, preset?: { name: string; birthDate?: string; role?: FamilyRole }): void => {
    setEditing(m ?? { id: "", name: "", order: members.length });
    setName(m?.name ?? preset?.name ?? "");
    setBirth(m?.birthDate ?? preset?.birthDate ?? "");
    setRole(m?.role ?? preset?.role ?? "child");
    setShowCompanions(false);
  };

  const saveMember = async (): Promise<void> => {
    if (!editing || !name.trim()) return;
    setBusy(true);
    try {
      await onSave({ ...editing, id: editing.id || newId(), name: name.trim(), birthDate: birth || undefined, role });
      setEditing(null);
    } finally {
      setBusy(false);
    }
  };

  const startEvent = (ev: AnnualEvent | null): void => {
    setEditingEvent(ev ?? { id: "", label: "", date: "", people: [] });
    setEvLabel(ev?.label ?? "");
    const full = ev ? (ev.date.length === 10 ? ev.date : `2000-${ev.date}`) : "";
    setEvDate(full);
    setEvYearKnown(ev ? ev.date.length === 10 : true);
    setEvPeople(ev?.people ?? []);
  };

  const saveEvent = async (): Promise<void> => {
    if (!editingEvent || !evLabel.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(evDate)) return;
    const value: AnnualEvent = {
      id: editingEvent.id || newId(),
      label: evLabel.trim(),
      date: evYearKnown ? evDate : evDate.slice(5),
      people: evPeople,
    };
    setBusy(true);
    try {
      await onSaveEvents(editingEvent.id ? events.map((e) => (e.id === value.id ? value : e)) : [...events, value]);
      setEditingEvent(null);
    } finally {
      setBusy(false);
    }
  };

  const removeEvent = async (id: string): Promise<void> => {
    if (!window.confirm("この日を消しますか？")) return;
    await onSaveEvents(events.filter((e) => e.id !== id));
    setEditingEvent(null);
  };

  const given = (n: string): string => n.trim().split(/\s+/).pop() ?? n;
  const listed = new Set(members.map((m) => given(m.name)));

  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>家族と毎年の日</h3>

        {!editing && !editingEvent && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6, marginBottom: 12 }}>
            <button type="button" onClick={() => setTab("family")} style={{ ...chipStyle(tab === "family"), padding: "8px 4px" }}>
              家族
            </button>
            <button type="button" onClick={() => setTab("annual")} style={{ ...chipStyle(tab === "annual"), padding: "8px 4px" }}>
              毎年の日
            </button>
          </div>
        )}

        {editing ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label style={labelStyle}>名前</label>
              <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="例：はなこ" />
            </div>
            <div>
              <label style={labelStyle}>続柄</label>
              <div style={{ display: "flex", gap: 6 }}>
                {ROLES.map((r) => (
                  <button key={r.id} type="button" onClick={() => setRole(r.id)} style={chipStyle(role === r.id)}>
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label style={labelStyle}>誕生日（年表と「もうすぐ」に自動で出る）</label>
              <input type="date" style={inputStyle} value={birth} onChange={(e) => setBirth(e.target.value)} />
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => void saveMember()} disabled={busy || !name.trim()} style={{ ...primaryButtonStyle, flex: 2 }}>
                {busy ? "保存中…" : "保存"}
              </button>
              <button type="button" onClick={() => setEditing(null)} style={{ ...secondaryButtonStyle, flex: 1 }}>
                戻る
              </button>
            </div>
            {editing.id && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`${editing.name}を一覧から外しますか？\n書いた記録は消えずに残ります。`)) {
                    void onDelete(editing.id).then(() => setEditing(null));
                  }
                }}
                style={{ ...secondaryButtonStyle, color: DANGER_COLOR, borderColor: `${DANGER_COLOR}66` }}
              >
                一覧から外す
              </button>
            )}
          </div>
        ) : editingEvent ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label style={labelStyle}>名前</label>
              <input style={inputStyle} value={evLabel} onChange={(e) => setEvLabel(e.target.value)} placeholder="例：結婚記念日" />
            </div>
            <div>
              <label style={labelStyle}>日付</label>
              <input type="date" style={inputStyle} value={evDate} onChange={(e) => setEvDate(e.target.value)} />
              <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, fontSize: "0.82rem", color: TEXT_SUB }}>
                <input type="checkbox" checked={evYearKnown} onChange={(e) => setEvYearKnown(e.target.checked)} />
                始まった年も合っている（〇周年が出る・年表にも載る）
              </label>
            </div>
            <div>
              <label style={labelStyle}>関係する人（選ばなければ家族全員）</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {people.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setEvPeople((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]))}
                    style={chipStyle(evPeople.includes(p.id), p.color)}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => void saveEvent()} disabled={busy || !evLabel.trim() || !evDate} style={{ ...primaryButtonStyle, flex: 2 }}>
                {busy ? "保存中…" : "保存"}
              </button>
              <button type="button" onClick={() => setEditingEvent(null)} style={{ ...secondaryButtonStyle, flex: 1 }}>
                戻る
              </button>
            </div>
            {editingEvent.id && (
              <button type="button" onClick={() => void removeEvent(editingEvent.id)} style={{ ...secondaryButtonStyle, color: DANGER_COLOR, borderColor: `${DANGER_COLOR}66` }}>
                削除
              </button>
            )}
          </div>
        ) : tab === "family" ? (
          <>
            <div style={{ borderTop: `1px solid ${LINE}`, marginBottom: 14 }}>
              {members.map((m) => (
                <button key={m.id} type="button" onClick={() => startEdit(m)} style={rowStyle}>
                  <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    <span style={{ fontWeight: 600 }}>{m.name}</span>
                    <span style={{ fontSize: "0.74rem", color: TEXT_MUTED, marginLeft: 8 }}>{roleLabel(m.role)}</span>
                  </span>
                  <span style={{ fontSize: "0.8rem", color: TEXT_MUTED, flexShrink: 0 }}>{formatExactAge(m.birthDate) || "誕生日なし"} ›</span>
                </button>
              ))}
              {members.length === 0 && <p style={{ color: TEXT_MUTED, fontSize: "0.85rem" }}>まだ誰もいない。</p>}
            </div>
            {showCompanions && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: "0.78rem", color: TEXT_MUTED, marginBottom: 6 }}>人物名鑑に入っている人（タップで名前と誕生日を持ってくる）</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {companions
                    .filter((c) => !listed.has(given(c.name)))
                    .map((c) => (
                      <button key={c.id} type="button" onClick={() => startEdit(null, { name: c.name.trim().split(/\s+/).pop() ?? c.name, birthDate: c.birthDate, role: "other" })} style={chipStyle(false)}>
                        {c.name}
                        {c.birthDate ? "" : "（誕生日なし）"}
                      </button>
                    ))}
                </div>
              </div>
            )}
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => startEdit(null)} style={{ ...primaryButtonStyle, flex: 2 }}>
                ＋ 足す
              </button>
              {companions.length > 0 && (
                <button type="button" onClick={() => setShowCompanions((v) => !v)} style={{ ...secondaryButtonStyle, flex: 2, fontSize: "0.82rem" }}>
                  人物名鑑から
                </button>
              )}
              <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
                閉じる
              </button>
            </div>
          </>
        ) : (
          <>
            <p style={{ fontSize: "0.78rem", color: TEXT_MUTED, margin: "0 0 8px", lineHeight: 1.7 }}>誕生日は家族の設定から自動で出るので、ここはそれ以外の日（結婚記念日など）。</p>
            <div style={{ borderTop: `1px solid ${LINE}`, marginBottom: 14 }}>
              {events.map((ev) => (
                <button key={ev.id} type="button" onClick={() => startEvent(ev)} style={rowStyle}>
                  <span style={{ fontWeight: 600, minWidth: 0, overflowWrap: "anywhere" }}>{ev.label}</span>
                  <span style={{ fontSize: "0.8rem", color: TEXT_MUTED, flexShrink: 0 }}>{(ev.date.length === 10 ? ev.date.slice(5) : ev.date).replace("-", "/")} ›</span>
                </button>
              ))}
              {events.length === 0 && <p style={{ color: TEXT_MUTED, fontSize: "0.85rem" }}>まだない。</p>}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => startEvent(null)} style={{ ...primaryButtonStyle, flex: 2 }}>
                ＋ 足す
              </button>
              <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
                閉じる
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default MembersSheet;
