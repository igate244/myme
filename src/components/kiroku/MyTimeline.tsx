// src/components/kiroku/MyTimeline.tsx — 年表のタブの「私の年表」。節目と家族の出来事（2026-12-19 作り直し、12-29 に子どもの成長と分けた）
//
// 毎日の日記は別にあるので、ここは節目・家族の出来事の場所。子どもの記録と作品は、となりの「子どもの成長」（GrowthSection）。
// 誕生（誕生日）と毎年の日の始まりは、家族の設定から自動で出す（記録としては保存しない）。子の誕生は両方に出る。
// データは今までの表のまま（lifeLogs / familyMembers）。
import React, { useCallback, useMemo, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { GrowthLog, LifeLog } from "../../domain/models";
import { buildTimeline, fixedEvents, groupByYear, type TimelineEntry } from "../../domain/timeline";
import { lifeLogsQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { useBackClose } from "../../hooks/useBackClose";
import { useTarget } from "../../hooks/useTarget";
import LoadError from "../LoadError";
import { setNewIntent, takeNewIntent } from "../../navigation";
import type { OpenFn } from "../../navigation";
import WriteButton from "../WriteButton";
import YearMoney from "../money/YearMoney";
import EntryEditor, { type EntryDraft, type EntrySave } from "./EntryEditor";
import { LIFE_TAGS, lifeTag } from "./common";
import type { useFamily } from "./useFamily";
import {
  scrollAreaStyle,
  contentMaxWidth,
  fixedHeaderStyle,
  secondaryButtonStyle,
  errorTextStyle,
  emptyStateStyle,
  chipStyle,
  LINE,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
} from "../uiStyles";

type Props = { family: ReturnType<typeof useFamily>; head: React.ReactNode; onOpen: OpenFn; onMembers: () => void };

const NO_LIFE: LifeLog[] = [];
const NO_GROWTH: GrowthLog[] = [];

const smallButton: React.CSSProperties = { ...secondaryButtonStyle, padding: "6px 12px", fontSize: "0.8rem" };
const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

const MyTimeline: React.FC<Props> = ({ family, head, onOpen, onMembers }) => {
  const store = useLifeStore();
  const life = useLive(lifeLogsQ);
  const lifeLogs = life.data ?? NO_LIFE;
  const { people } = family;
  const { saving, error, run } = useSaving();

  // 印で絞る（もう一度押すと外れる）
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState<Extract<EntryDraft, { kind: "life" }> | null>(() => (takeNewIntent("life") ? { kind: "life", item: null } : null));

  useBackClose(draft !== null, () => setDraft(null));

  useTarget(["life"], !life.loading, (t) => {
    const item = lifeLogs.find((l) => l.id === t.id);
    if (item) setDraft({ kind: "life", item });
  });

  const colorOf = useCallback((w: string): string => people.find((p) => p.id === w)?.color ?? TEXT_MUTED, [people]);
  const nameOf = useCallback((w: string): string => people.find((p) => p.id === w)?.name ?? (w === "family" ? "家族" : "（一覧にない人）"), [people]);

  const timeline = useMemo(() => buildTimeline(lifeLogs, NO_GROWTH, fixedEvents(people, family.events)), [lifeLogs, people, family.events]);
  const shown = useMemo(() => timeline.filter((e) => !tagFilter || e.tags.includes(tagFilter)), [timeline, tagFilter]);

  const years = useMemo(() => groupByYear(shown), [shown]);

  const open = (e: TimelineEntry): void => {
    if (e.kind === "event") onMembers();
    else if (e.kind === "life") setDraft({ kind: "life", item: e.item });
  };

  const save = async (value: EntrySave): Promise<void> => {
    if (value.kind !== "life") return;
    const input = { date: value.date, title: value.title, detail: value.detail, tags: value.tags, people: value.people };
    if (await run(() => (value.id ? store.updateLifeLog(value.id, input) : store.addLifeLog(input)))) setDraft(null);
  };

  const remove = async (id: string): Promise<void> => {
    if (await run(() => store.deleteLifeLog(id), "削除に失敗しました")) setDraft(null);
  };

  return (
    <>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 12 }}>
          {head}
          <div style={{ display: "flex", gap: 6, alignItems: "center", overflowX: "auto", margin: "-2px -16px 0", padding: "0 16px 2px", scrollbarWidth: "none" }}>
            {LIFE_TAGS.map((t) => (
              <button key={t.id} type="button" aria-pressed={tagFilter === t.id} onClick={() => setTagFilter(tagFilter === t.id ? null : t.id)} style={{ ...chipStyle(tagFilter === t.id), flexShrink: 0 }}>
                {t.label}
              </button>
            ))}
            <button type="button" onClick={onMembers} style={{ ...smallButton, borderStyle: "dashed", borderRadius: 999, padding: "4px 12px", fontSize: "0.76rem", flexShrink: 0, whiteSpace: "nowrap" }}>
              家族と毎年の日
            </button>
          </div>
        </div>
      </div>

      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 48, minWidth: 0 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
          {life.error ? (
            <LoadError message="年表を読み込めなかった" onRetry={life.retry} />
          ) : life.loading ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : shown.length === 0 ? (
            <p style={emptyStateStyle}>{lifeLogs.length === 0 ? "まだ記録がない。右下の「＋」から節目を残していこう。" : "見つからなかった。"}</p>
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
                  {!isCollapsed && <YearMoney year={Number(year)} onOpen={() => onOpen("money")} />}
                  {!isCollapsed && (
                    <div style={{ borderLeft: "1.5px solid rgba(226,195,155,0.18)", marginLeft: 5, paddingLeft: 12, display: "flex", flexDirection: "column", gap: 4 }}>
                      {entries.map((e) => {
                        const isEvent = e.kind === "event";
                        const color = colorOf(e.who);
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
                              </span>
                              {!isEvent && e.tags.length > 0 && (
                                <span style={{ marginLeft: "auto", display: "flex", gap: 3, flexShrink: 0 }}>
                                  {e.tags.map((t) => {
                                    const def = lifeTag(t);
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
          if (c.intent === "life") {
            setDraft({ kind: "life", item: null, people: ["self"] });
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
          children={[]}
          saving={saving}
          onSave={(v) => void save(v)}
          onDelete={draft.item ? () => draft.item && void remove(draft.item.id) : undefined}
          onClose={() => setDraft(null)}
        />
      )}
    </>
  );
};

export default MyTimeline;
