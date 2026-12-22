// src/components/KirokuSection.tsx — 家族の年表。2026-12-19 作り直し、同日「見た目C」。12-20 からホームは「やること」、ここは下のタブの2番目（#/timeline）。
//
// 毎日の日記は別のアプリで書いているので、ここは節目・家族の出来事・子どもの成長の場所。
// 上の「今日のToDo」「これから」「この日の過去」は 2026-12-21 に外した（日記の画面で見られるので。SHOW_TOP_CARDS で戻せる）。
// 旧「ライフログ」と「子どもの記録」を1本の年表にまとめた画面。
// ふだんは家族全員の目線。自分・家族の誰かを選ぶと、その人に関係する記録だけになる。
// 誕生（誕生日）と毎年の日の始まりは、家族の設定から自動で出す（記録としては保存しない）。
// データは今までの表のまま（lifeLogs / growthLogs / familyMembers）。
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import type { GrowthLog, LifeLog } from "../domain/models";
import { buildTimeline, fixedEvents, groupByYear, isRelated, onThisDay, yearsAgo, type TimelineEntry } from "../domain/timeline";
import { isFutureFor } from "../domain/future";
import { useBackClose } from "../hooks/useBackClose";
import { setNewIntent, takeNewIntent } from "../navigation";
import type { OpenFn } from "../navigation";
import { formatExactAge } from "../utils/dateUtils";
import { newId } from "../utils/id";
import PersonRow, { ALL } from "./PersonRow";
import WriteButton from "./WriteButton";
import FutureRow from "./korekara/FutureRow";
import { useFuture } from "./korekara/useFuture";
import { useTodos } from "./todo/useTodos";
import { addDays, dueNow } from "../domain/todos";
import EntryEditor, { type EntryDraft, type EntrySave } from "./kiroku/EntryEditor";
import MembersSheet from "./kiroku/MembersSheet";
import { GROWTH_TAGS, LIFE_TAGS, growthTag, lifeTag } from "./kiroku/common";
import { useFamily } from "./kiroku/useFamily";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  fixedHeaderStyle,
  pageTitleStyle,
  cardLabelStyle,
  secondaryButtonStyle,
  inputStyle,
  errorTextStyle,
  emptyStateStyle,
  SURFACE,
  LINE,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
} from "./uiStyles";

type Props = { onOpen: OpenFn };

/** 上の「今日のToDo」「VISION の近いもの」「この日の過去」を出すか。日記の画面で見られるので外した（2026-12-21 本人の指定）。戻すときは true に */

const SHOW_TOP_CARDS = false;

/** 年表を絞る印（出来事の印＋子どもの成長の印。「その他」は両方に当たる） */
const TAG_FILTERS = [...LIFE_TAGS.filter((t) => t.id !== "other"), ...GROWTH_TAGS.filter((t) => t.id !== "other"), LIFE_TAGS.find((t) => t.id === "other")!];

const smallButton: React.CSSProperties = { ...secondaryButtonStyle, padding: "6px 12px", fontSize: "0.8rem" };
const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

const KirokuSection: React.FC<Props> = ({ onOpen }) => {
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
  // 印で絞る（分岐点・家族・仕事・趣味・成長の印など。もう一度押すと外れる）
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const turningOnly = tagFilter !== null;
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState<EntryDraft | null>(() =>
    takeNewIntent("life") ? { kind: "life", item: null } : takeNewIntent("growth") ? { kind: "growth", item: null } : null,
  );
  const [showMembers, setShowMembers] = useState(false);
  const [searching, setSearching] = useState(false);
  const future = useFuture(family);
  const { todos } = useTodos();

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
      .filter((e) => !tagFilter || e.tags.includes(tagFilter))
      .filter((e) => !q || [e.title, e.body].some((v) => v?.toLowerCase().includes(q)));
  }, [timeline, who, query, tagFilter, people]);

  const years = useMemo(() => groupByYear(shown), [shown]);

  // これから：近い順に3つ（見直しの日は2週間以内のときだけ）
  const soon = useMemo(() => {
    const in14 = addDays(future.today, 14); // 日本時間で（toISOString だと朝9時前は前の日になる）
    return future.entries
      .filter((e) => e.date && e.date >= future.today)
      .filter((e) => e.kind !== "review" || e.date! <= in14)
      .filter((e) => who === ALL || isFutureFor(e, who))
      .slice(0, 3);
  }, [future.entries, future.today, who]);

  const past = useMemo(() => {
    if (query || turningOnly) return [];
    const recs = timeline.filter((e) => e.kind !== "event").filter((e) => who === ALL || isRelated(e, who, people));
    return onThisDay(recs, future.today).entries.slice(0, 2);
  }, [timeline, who, people, query, turningOnly, future.today]);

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


  return (
    <div style={outerStyle}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h1 style={{ ...pageTitleStyle, flex: 1 }}>家族の年表</h1>
            <button type="button" onClick={() => setSearching((v) => !v)} style={{ ...smallButton, color: searching ? ACCENT : undefined }}>
              探す
            </button>
            <button type="button" onClick={() => onOpen("settings")} style={smallButton}>
              設定
            </button>
          </div>
          <PersonRow
            people={people}
            value={who}
            onChange={setWho}
            trailing={
              <button
                type="button"
                onClick={() => setShowMembers(true)}
                style={{ ...smallButton, borderStyle: "dashed", flexShrink: 0, whiteSpace: "nowrap" }}
              >
                家族と毎年の日
              </button>
            }
          />
          <div style={{ display: "flex", gap: 5, overflowX: "auto", margin: "-4px -2px 0", padding: "0 2px 2px", scrollbarWidth: "none" }}>
            {TAG_FILTERS.map((t) => {
              const on = tagFilter === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTagFilter(on ? null : t.id)}
                  style={{ flexShrink: 0, fontSize: "0.72rem", padding: "3px 10px", borderRadius: 999, border: `1px solid ${on ? t.color : `${t.color}55`}`, background: on ? `${t.color}33` : "transparent", color: on ? t.color : TEXT_SUB, whiteSpace: "nowrap" }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          {searching && (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="言葉で探す"
                autoFocus
                style={{ ...inputStyle, flex: 1, minWidth: 0, padding: "7px 12px", fontSize: "0.88rem" }}
              />
            </div>
          )}
        </div>
      </div>

      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 48, minWidth: 0 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
          {SHOW_TOP_CARDS && !query && !turningOnly && dueNow(todos, future.today).length > 0 && (
            <button
              type="button"
              onClick={() => onOpen("home")}
              style={{ width: "100%", textAlign: "left", marginBottom: 16, background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: "12px 14px", color: TEXT_MAIN, display: "flex", alignItems: "center", gap: 10 }}
            >
              <span style={{ width: 8, height: 8, borderRadius: 999, background: ACCENT, flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: "0.78rem", color: ACCENT, fontWeight: 700, marginRight: 8 }}>今日のToDo {dueNow(todos, future.today).length}</span>
                <span style={{ fontSize: "0.9rem", ...wrap }}>{dueNow(todos, future.today).slice(0, 3).map((t) => t.title).join("・")}</span>
              </span>
              <span style={{ color: TEXT_MUTED }}>›</span>
            </button>
          )}
          {SHOW_TOP_CARDS && !query && !turningOnly && soon.length > 0 && (
            <section style={{ marginBottom: 18 }}>
              <div style={{ display: "flex", alignItems: "baseline", marginBottom: 8 }}>
                <span style={{ ...cardLabelStyle, marginBottom: 0, flex: 1 }}>VISION</span>
                <button type="button" onClick={() => onOpen("korekara")} style={{ background: "transparent", border: "none", color: ACCENT, fontSize: "0.8rem", padding: "4px 0" }}>
                  未来の年表 ›
                </button>
              </div>
              {soon.map((e, i) => (
                <FutureRow key={e.id} entry={e} people={people} today={future.today} last={i === soon.length - 1} onOpen={() => onOpen("korekara")} />
              ))}
            </section>
          )}
          {SHOW_TOP_CARDS && past.length > 0 && (
            <section style={{ marginBottom: 18, background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: "12px 14px" }}>
              <span style={cardLabelStyle}>この日の過去</span>
              {past.map((e) => (
                <button key={e.id} type="button" onClick={() => open(e)} style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", color: TEXT_MAIN, padding: "4px 0" }}>
                  <span style={{ fontSize: "0.75rem", color: ACCENT, fontWeight: 700, marginRight: 8 }}>{yearsAgo(e.date, future.today)}年前</span>
                  <span style={{ fontWeight: 700, ...wrap }}>{e.title}</span>
                </button>
              ))}
            </section>
          )}
          {loading ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : shown.length === 0 ? (
            <p style={emptyStateStyle}>{recordCount === 0 ? "まだ記録がない。右下の「＋」から節目を残していこう。" : "見つからなかった。"}</p>
          ) : (
            years.map(({ year, entries }) => {
              const isCollapsed = collapsed[year] === true;
              return (
                <section key={year} style={{ marginBottom: 12 }}>
                  <button
                    type="button"
                    onClick={() => setCollapsed((p) => ({ ...p, [year]: !isCollapsed }))}
                    style={{ display: "flex", alignItems: "baseline", gap: 8, background: "transparent", border: "none", color: TEXT_MAIN, padding: "2px 2px 6px", width: "100%", textAlign: "left" }}
                  >
                    <span style={{ fontSize: "1rem", fontWeight: 800, letterSpacing: "0.04em" }}>{year}</span>
                    <span style={{ fontSize: "0.76rem", color: TEXT_MUTED }}>{entries.length}件</span>
                    <span style={{ marginLeft: "auto", fontSize: "0.8rem", color: TEXT_MUTED }}>{isCollapsed ? "開く" : "閉じる"}</span>
                  </button>
                  {!isCollapsed && (
                    <div style={{ borderLeft: "1.5px solid rgba(226,195,155,0.18)", marginLeft: 5, paddingLeft: 12, display: "flex", flexDirection: "column", gap: 4 }}>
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
                              // VISION と同じ柔らかいカード（枠なし・うすい面・角丸14）。縦幅は前のまま（2026-12-23 本人）
                              background: isEvent ? "transparent" : "rgba(236,230,218,0.04)",
                              border: isEvent ? `1px dashed ${LINE}` : "1px solid transparent",
                              borderRadius: 14,
                              padding: "6px 12px",
                              color: "inherit",
                              display: "flex",
                              flexDirection: "column",
                              gap: 1,
                              minWidth: 0,
                              width: "100%",
                            }}
                          >
                            <span style={{ position: "absolute", left: -18, top: 11, width: 7, height: 7, borderRadius: 999, background: color }} />
                            <span style={{ display: "flex", gap: 6, alignItems: "baseline", fontSize: "0.68rem", color: TEXT_MUTED, minWidth: 0, lineHeight: 1.4 }}>
                              <span style={{ flexShrink: 0 }}>{e.date.slice(5).replace("-", "/")}</span>
                              <span style={{ color: TEXT_SUB, fontWeight: 500, minWidth: 0, ...wrap }}>
                                {isEvent ? (e.tags.includes("birthday") ? "誕生日" : "毎年の日") : label}
                                {age && <span style={{ color: TEXT_MUTED, fontWeight: 500 }}> {age}</span>}
                              </span>
                              {!isEvent && e.tags.length > 0 && (
                                <span style={{ marginLeft: "auto", display: "flex", gap: 3, flexShrink: 0 }}>
                                  {e.tags.map((t) => {
                                    const def = e.kind === "growth" ? growthTag(t) : lifeTag(t);
                                    return (
                                      <span key={t} style={{ fontSize: "0.6rem", color: TEXT_MUTED, background: "rgba(236,230,218,0.06)", borderRadius: 999, padding: "1px 7px", lineHeight: 1.5 }}>
                                        {def.label}
                                      </span>
                                    );
                                  })}
                                </span>
                              )}
                            </span>
                            <span style={{ fontWeight: 500, fontSize: "0.88rem", color: TEXT_MAIN, lineHeight: 1.4, ...wrap }}>{e.title}</span>
                            {e.body && (
                              <span
                                style={{
                                  fontSize: "0.74rem",
                                  color: TEXT_SUB,
                                  lineHeight: 1.45,
                                  display: "-webkit-box",
                                  WebkitLineClamp: 1,
                                  WebkitBoxOrient: "vertical",
                                  overflow: "hidden",
                                  ...wrap,
                                }}
                              >
                                {e.body}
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

      <WriteButton
        onPick={(c) => {
          if (c.intent === "life" || c.intent === "growth") {
            if (c.intent === "growth") setDraft({ kind: "growth", item: null, childId: children.some((ch) => ch.id === who) ? who : undefined });
            else openNew();
            return;
          }
          setNewIntent(c.intent);
          onOpen(c.view, c.tab);
        }}
      />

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
