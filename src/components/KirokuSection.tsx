// src/components/KirokuSection.tsx — きろく（2026-12-19 作り直し）
//
// 旧「ライフログ」と「子どもの記録」を1本の年表にまとめた画面。
// ふだんは家族全員の目線。自分・家族の誰かを選ぶと、その人に関係する記録だけになる。
// 誕生（誕生日）と毎年の日の始まりは、家族の設定から自動で出す（記録としては保存しない）。
// データは今までの表のまま（lifeLogs / growthLogs / familyMembers）。
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import type { GrowthLog, LifeLog } from "../domain/models";
import { buildTimeline, fixedEvents, groupByYear, isRelated, type TimelineEntry } from "../domain/timeline";
import { useBackClose } from "../hooks/useBackClose";
import { takeNewIntent } from "../navigation";
import { formatExactAge } from "../utils/dateUtils";
import { newId } from "../utils/id";
import SectionHeader from "./SectionHeader";
import EntryEditor, { type EntryDraft, type EntrySave } from "./kiroku/EntryEditor";
import MembersSheet from "./kiroku/MembersSheet";
import { growthTag, lifeTag } from "./kiroku/common";
import { useFamily } from "./kiroku/useFamily";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  addButtonStyle,
  inputStyle,
  chipStyle,
  chipRowStyle,
  errorTextStyle,
  emptyStateStyle,
  SURFACE,
  LINE,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  SECTION_COLORS,
} from "./uiStyles";

type Props = { onBack: () => void };

const ALL = "__all";
const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

const KirokuSection: React.FC<Props> = ({ onBack }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const [lifeLogs, setLifeLogs] = useState<LifeLog[]>([]);
  const [growthLogs, setGrowthLogs] = useState<GrowthLog[]>([]);
  const family = useFamily();
  const { people, members } = family;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [who, setWho] = useState<string>(ALL);
  const [query, setQuery] = useState("");
  const [turningOnly, setTurningOnly] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState<EntryDraft | null>(() =>
    takeNewIntent("life") ? { kind: "life", item: null } : takeNewIntent("growth") ? { kind: "growth", item: null } : null,
  );
  const [showMembers, setShowMembers] = useState(false);

  useBackClose(draft !== null, () => setDraft(null));
  useBackClose(showMembers, () => setShowMembers(false));

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [l, g] = await Promise.all([store.getLifeLogs(user.uid), store.getGrowthLogs()]);
      setLifeLogs(l);
      setGrowthLogs(g);
      setError(null);
    } catch (e) {
      console.error(e);
      setError("読み込みに失敗しました");
    } finally {
      setLoading(false);
    }
  }, [user, store]);

  useEffect(() => {
    void load();
  }, [load]);

  const colorOf = useCallback((w: string): string => people.find((p) => p.id === w)?.color ?? TEXT_MUTED, [people]);
  const nameOf = useCallback((w: string): string => people.find((p) => p.id === w)?.name ?? (w === "family" ? "家族" : "（一覧にない人）"), [people]);
  const children = useMemo(() => people.filter((p) => p.role === "child"), [people]);

  const timeline = useMemo(
    () => buildTimeline(lifeLogs, growthLogs, fixedEvents(people, family.events)),
    [lifeLogs, growthLogs, people, family.events],
  );
  const recordCount = lifeLogs.length + growthLogs.length;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return timeline
      .filter((e) => who === ALL || isRelated(e, who, people))
      .filter((e) => !turningOnly || e.tags.includes("turning_point"))
      .filter((e) => !q || [e.title, e.body].some((v) => v?.toLowerCase().includes(q)));
  }, [timeline, who, query, turningOnly, people]);

  const years = useMemo(() => groupByYear(shown), [shown]);

  const openNew = (): void => {
    if (who !== ALL && children.some((c) => c.id === who)) setDraft({ kind: "growth", item: null, childId: who });
    else setDraft({ kind: "life", item: null, people: who === ALL ? ["self"] : who === "self" ? ["self"] : ["self", who] });
  };

  const open = (e: TimelineEntry): void => {
    if (e.kind === "event") {
      setShowMembers(true);
      return;
    }
    setDraft(e.kind === "life" ? { kind: "life", item: e.item } : { kind: "growth", item: e.item });
  };

  const save = async (value: EntrySave): Promise<void> => {
    if (!user) return;
    setSaving(true);
    try {
      if (value.kind === "life") {
        const input = { date: value.date, title: value.title, detail: value.detail, tags: value.tags, people: value.people };
        if (value.id) await store.updateLifeLog(user.uid, value.id, input);
        else await store.addLifeLog(user.uid, input);
      } else {
        const old = value.id ? growthLogs.find((g) => g.id === value.id) : undefined;
        await store.saveGrowthLog({
          ...(old ?? {}),
          id: value.id ?? newId(),
          childId: value.childId,
          date: value.date,
          content: value.content,
          tags: value.tags,
          createdAt: value.createdAt ?? old?.createdAt ?? Date.now(),
        });
      }
      setDraft(null);
      await load();
    } catch (e) {
      console.error(e);
      setError("保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (d: EntryDraft): Promise<void> => {
    if (!user || !d.item) return;
    try {
      if (d.kind === "life") await store.deleteLifeLog(user.uid, d.item.id);
      else await store.deleteGrowthLog(d.item.id);
      setDraft(null);
      await load();
    } catch (e) {
      console.error(e);
      setError("削除に失敗しました");
    }
  };

  const whoChips = [{ id: ALL, label: "家族全員" }, ...people.map((p) => ({ id: p.id, label: p.name }))];

  return (
    <div style={outerStyle}>
      <SectionHeader
        title="きろく"
        onBack={onBack}
        accentColor={SECTION_COLORS.lifeLog}
        action={
          <button type="button" onClick={openNew} style={addButtonStyle}>
            ＋ 書く
          </button>
        }
      >
        <div style={chipRowStyle}>
          {whoChips.map((c) => (
            <button key={c.id} type="button" onClick={() => setWho(c.id)} style={chipStyle(who === c.id, c.id === ALL ? undefined : colorOf(c.id))}>
              {c.label}
            </button>
          ))}
          <button type="button" onClick={() => setShowMembers(true)} style={{ ...chipStyle(false), borderStyle: "dashed" }}>
            家族と毎年の日
          </button>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button type="button" onClick={() => setTurningOnly((v) => !v)} style={{ ...chipStyle(turningOnly, lifeTag("turning_point").color), flexShrink: 0 }}>
            分岐点
          </button>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="言葉で探す"
            style={{ ...inputStyle, flex: 1, minWidth: 0, padding: "7px 12px", fontSize: "0.88rem" }}
          />
        </div>
      </SectionHeader>

      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 48, minWidth: 0 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
          {loading ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : shown.length === 0 ? (
            <p style={emptyStateStyle}>{recordCount === 0 ? "まだ記録がない。「＋ 書く」から残していこう。" : "見つからなかった。"}</p>
          ) : (
            years.map(({ year, entries }) => {
              const isCollapsed = collapsed[year] === true;
              return (
                <section key={year} style={{ marginBottom: 18 }}>
                  <button
                    type="button"
                    onClick={() => setCollapsed((p) => ({ ...p, [year]: !isCollapsed }))}
                    style={{ display: "flex", alignItems: "baseline", gap: 8, background: "transparent", border: "none", color: TEXT_MAIN, padding: "4px 2px 8px", width: "100%", textAlign: "left" }}
                  >
                    <span style={{ fontSize: "1.15rem", fontWeight: 800, letterSpacing: "0.04em" }}>{year}</span>
                    <span style={{ fontSize: "0.76rem", color: TEXT_MUTED }}>{entries.length}件</span>
                    <span style={{ marginLeft: "auto", fontSize: "0.8rem", color: TEXT_MUTED }}>{isCollapsed ? "開く" : "閉じる"}</span>
                  </button>
                  {!isCollapsed && (
                    <div style={{ borderLeft: `1px solid ${LINE}`, marginLeft: 6, paddingLeft: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                      {entries.map((e) => {
                        const isEvent = e.kind === "event";
                        const color = isEvent ? colorOf(e.who) : colorOf(e.who);
                        const person = e.kind === "growth" ? people.find((p) => p.id === e.who) : undefined;
                        const age = person ? formatExactAge(person.birthDate, e.date) : "";
                        const related = e.kind === "life" ? (e.item.people ?? ["self"]) : e.kind === "event" ? e.people : [e.who];
                        const label = related.length > 2 ? "家族" : related.map(nameOf).join("・") || "家族";
                        return (
                          <button
                            key={`${e.kind}-${e.id}`}
                            type="button"
                            onClick={() => open(e)}
                            style={{
                              position: "relative",
                              textAlign: "left",
                              background: isEvent ? "transparent" : SURFACE,
                              border: isEvent ? `1px dashed ${LINE}` : `1px solid ${LINE}`,
                              borderRadius: 12,
                              padding: isEvent ? "8px 12px" : "10px 12px",
                              color: "inherit",
                              display: "flex",
                              flexDirection: "column",
                              gap: 4,
                              minWidth: 0,
                              width: "100%",
                            }}
                          >
                            <span style={{ position: "absolute", left: -20, top: 16, width: 9, height: 9, borderRadius: 999, background: color }} />
                            <span style={{ display: "flex", gap: 8, alignItems: "baseline", fontSize: "0.74rem", color: TEXT_MUTED, minWidth: 0 }}>
                              <span style={{ flexShrink: 0 }}>{e.date.slice(5).replace("-", "/")}</span>
                              <span style={{ color, fontWeight: 700, minWidth: 0, ...wrap }}>
                                {isEvent ? (e.tags.includes("birthday") ? "誕生日" : "毎年の日") : label}
                                {age && <span style={{ color: TEXT_MUTED, fontWeight: 500 }}> {age}</span>}
                              </span>
                            </span>
                            <span style={{ fontWeight: 700, fontSize: "0.95rem", color: TEXT_MAIN, lineHeight: 1.5, ...wrap }}>{e.title}</span>
                            {e.body && (
                              <span
                                style={{
                                  fontSize: "0.82rem",
                                  color: TEXT_SUB,
                                  lineHeight: 1.6,
                                  display: "-webkit-box",
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: "vertical",
                                  overflow: "hidden",
                                  ...wrap,
                                }}
                              >
                                {e.body}
                              </span>
                            )}
                            {!isEvent && e.tags.length > 0 && (
                              <span style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                                {e.tags.map((t) => {
                                  const def = e.kind === "growth" ? growthTag(t) : lifeTag(t);
                                  return (
                                    <span key={t} style={{ fontSize: "0.68rem", color: def.color, border: `1px solid ${def.color}55`, borderRadius: 999, padding: "0 7px" }}>
                                      {def.label}
                                    </span>
                                  );
                                })}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>

      {draft && (
        <EntryEditor
          draft={draft}
          people={people}
          children={children}
          saving={saving}
          onSave={(v) => void save(v)}
          onDelete={draft.item ? () => void remove(draft) : undefined}
          onClose={() => setDraft(null)}
        />
      )}

      {showMembers && (
        <MembersSheet
          members={members}
          events={family.events}
          people={people}
          onSave={family.saveMember}
          onDelete={async (id) => {
            await family.deleteMember(id);
            if (who === id) setWho(ALL);
          }}
          onSaveEvents={family.saveEvents}
          onClose={() => setShowMembers(false)}
        />
      )}
    </div>
  );
};

export default KirokuSection;
