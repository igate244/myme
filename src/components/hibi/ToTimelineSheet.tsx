// src/components/hibi/ToTimelineSheet.tsx — 日記から年表へ（2026-12-22）
// AI が日記を要約して年表の候補を出す → 残すものを選ぶ → 確認画面で直す → 登録。いきなり登録はしない。
// 保存先は年表と同じ表（出来事は lifeLogs、子どもの成長は growthLogs）。
import React, { useEffect, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { timelineCandidates, type TimelineCandidate } from "../../domain/aiDiary";
import { kidFields, toggleKid } from "../../domain/growth";
import type { DiaryEntry } from "../../domain/models";
import { askGemini } from "../../infrastructure/gemini";
import { formatExactAge } from "../../utils/dateUtils";
import { newId } from "../../utils/id";
import { useBackClose } from "../../hooks/useBackClose";
import { useGeminiWords } from "../ai/useGeminiWords";
import { useFamily } from "../kiroku/useFamily";
import { GROWTH_TAGS, LIFE_TAGS } from "../kiroku/common";
import {
  modalOverlayStyle,
  modalContentStyle,
  sectionTitleStyle,
  labelStyle,
  inputStyle,
  textareaStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  chipStyle,
  errorTextStyle,
  LINE,
  ACCENT,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED, BG_COLOR,
} from "../uiStyles";

/** kids：子どもの成長のとき、だれの（何人でも） */
type Item = TimelineCandidate & { key: string; on: boolean; kids: string[] };

const ToTimelineSheet: React.FC<{ entry: DiaryEntry; geminiKey: string; onClose: () => void }> = ({ entry, geminiKey, onClose }) => {
  const store = useLifeStore();
  const family = useFamily();
  const { all: words } = useGeminiWords();
  const people = family.people;
  const children = people.filter((p) => p.role === "child");
  const [phase, setPhase] = useState<"loading" | "pick" | "edit" | "saving" | "done">("loading");
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(0);

  useBackClose(true, onClose);

  const run = async (): Promise<void> => {
    setPhase("loading");
    setError(null);
    try {
      const list = await timelineCandidates((parts, opts) => askGemini(geminiKey, parts, opts), entry, people, words);
      const next = list.map((c, i) => ({ ...c, kids: c.childId ? [c.childId] : [], key: `${i}-${c.title}`, on: list.length === 1 }));
      setItems(next);
      setPhase("pick");
    } catch (e) {
      console.error(e);
      setError(e instanceof Error ? e.message : "うまく作れなかった");
      setPhase("pick");
    }
  };

  // 家族の一覧が読めてから1回だけ聞く
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (asked || !family.loaded) return;
    setAsked(true);
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family.loaded, asked]);

  const update = (key: string, patch: Partial<Item>): void => setItems((list) => list.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  const toggleIn = (list: string[], id: string): string[] => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const chosen = items.filter((it) => it.on);
  /** 子どもの成長に変えた時の、はじめの「だれの」：出ている子ども全員。だれも出ていなければ、前と同じに1人目 */
  const seenIn = (it: Item): string[] => {
    const seen = children.map((c) => c.id).filter((id) => it.people.includes(id));
    return seen.length > 0 ? seen : [children[0].id];
  };
  const nobody = chosen.some((it) => it.kind === "growth" && it.kids.length === 0);

  const save = async (): Promise<void> => {
    const ready = chosen.filter((it) => it.title.trim() && (it.kind === "life" || it.kids.length > 0));
    if (ready.length === 0) return;
    setPhase("saving");
    setError(null);
    let n = 0;
    try {
      for (const it of ready) {
        if (it.kind === "life") {
          await store.addLifeLog({ date: it.date, title: it.title.trim(), detail: it.detail.trim() || undefined, tags: it.tags, people: it.people.length > 0 ? it.people : ["self"] });
        } else {
          await store.saveGrowthLog({
            id: newId(),
            ...kidFields(it.kids),
            date: it.date,
            content: [it.title.trim(), it.detail.trim()].filter(Boolean).join("\n"),
            tags: it.tags,
            createdAt: Date.now(),
          });
        }
        n++;
      }
      setSaved(n);
      setPhase("done");
    } catch (e) {
      console.error(e);
      setSaved(n);
      setError(`保存に失敗した（${n}件は残せた）`);
      setPhase("edit");
    }
  };

  const nameOf = (id: string): string => people.find((p) => p.id === id)?.name ?? "";

  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>{phase === "edit" || phase === "saving" ? "確認して直す" : "日記から年表へ"}</h3>
        <p style={{ margin: "-4px 0 12px", fontSize: "0.76rem", color: TEXT_MUTED }}>{entry.date.replace(/-/g, "/")} の日記から</p>
        {error && <p style={errorTextStyle}>{error}</p>}

        {phase === "loading" && <p style={{ color: ACCENT, fontSize: "0.9rem" }}>日記を読んで、年表に残す候補を考えています…</p>}

        {phase === "pick" && (
          <>
            {items.length === 0 ? (
              <p style={{ color: TEXT_SUB, fontSize: "0.88rem" }}>年表に残す候補が出なかった。</p>
            ) : (
              <>
                <p style={{ margin: "0 0 8px", fontSize: "0.8rem", color: TEXT_SUB }}>残すものを選んでね。次の画面で直せる。</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {items.map((it) => {
                    const who = (it.kind === "growth" ? it.kids : it.people).map(nameOf).filter(Boolean).join("・");
                    const age = it.kind === "growth" && it.kids.length === 1 ? formatExactAge(people.find((p) => p.id === it.kids[0])?.birthDate, it.date) : "";
                    return (
                      <button
                        key={it.key}
                        type="button"
                        onClick={() => update(it.key, { on: !it.on })}
                        style={{
                          display: "flex",
                          gap: 10,
                          alignItems: "flex-start",
                          textAlign: "left",
                          padding: "9px 10px",
                          borderRadius: 10,
                          border: `1px solid ${it.on ? ACCENT : LINE}`,
                          background: "transparent",
                          color: TEXT_MAIN,
                        }}
                      >
                        <span
                          style={{
                            flexShrink: 0,
                            width: 18,
                            height: 18,
                            marginTop: 2,
                            borderRadius: 5,
                            border: `1.5px solid ${it.on ? ACCENT : TEXT_MUTED}`,
                            background: it.on ? ACCENT : "transparent",
                            color: BG_COLOR,
                            fontSize: "0.75rem",
                            lineHeight: "16px",
                            textAlign: "center",
                          }}
                        >
                          {it.on ? "✓" : ""}
                        </span>
                        <span style={{ minWidth: 0, flex: 1 }}>
                          <span style={{ display: "block", fontSize: "0.7rem", color: TEXT_MUTED }}>
                            {it.date.slice(5).replace("-", "/")}　{it.kind === "growth" ? "子どもの成長" : "出来事"}
                            {who && `・${who}`}
                            {age && ` ${age}`}
                          </span>
                          <span style={{ display: "block", fontWeight: 700, fontSize: "0.9rem" }}>{it.title}</span>
                          {it.detail && <span style={{ display: "block", fontSize: "0.78rem", color: TEXT_SUB, marginTop: 2 }}>{it.detail}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              {items.length > 0 && (
                <button type="button" disabled={chosen.length === 0} onClick={() => setPhase("edit")} style={{ ...primaryButtonStyle, flex: 2, opacity: chosen.length === 0 ? 0.5 : 1 }}>
                  {chosen.length > 0 ? `${chosen.length}件を確認する` : "選んでね"}
                </button>
              )}
              <button type="button" onClick={() => void run()} style={{ ...secondaryButtonStyle, flex: 1 }}>
                もう一度考える
              </button>
            </div>
          </>
        )}

        {(phase === "edit" || phase === "saving") && (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {chosen.map((it, idx) => {
                const child = it.kids.length === 1 ? people.find((p) => p.id === it.kids[0]) : undefined;
                const age = it.kind === "growth" && child ? formatExactAge(child.birthDate, it.date) : "";
                const tagDefs = it.kind === "growth" ? GROWTH_TAGS : LIFE_TAGS;
                return (
                  <div key={it.key} style={{ border: `1px solid ${LINE}`, borderRadius: 12, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: "0.75rem", color: TEXT_MUTED, marginRight: "auto" }}>{idx + 1}件目</span>
                      <button type="button" onClick={() => update(it.key, { kind: "life", tags: [] })} style={{ ...chipStyle(it.kind === "life"), fontSize: "0.78rem" }}>
                        出来事
                      </button>
                      {children.length > 0 && (
                        <button
                          type="button"
                          onClick={() => update(it.key, { kind: "growth", tags: [], kids: it.kids.length > 0 ? it.kids : seenIn(it) })}
                          style={{ ...chipStyle(it.kind === "growth"), fontSize: "0.78rem" }}
                        >
                          子どもの成長
                        </button>
                      )}
                    </div>
                    {it.kind === "growth" && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {children.map((c) => (
                          <button key={c.id} type="button" aria-pressed={it.kids.includes(c.id)} onClick={() => update(it.key, { kids: toggleKid(it.kids, c.id, children.map((x) => x.id)) })} style={chipStyle(it.kids.includes(c.id), c.color)}>
                            {c.name}
                          </button>
                        ))}
                      </div>
                    )}
                    <div>
                      <label style={labelStyle}>
                        日付
                        {age && (
                          <span style={{ marginLeft: 8, color: TEXT_MUTED, fontWeight: 500 }}>
                            （{child?.name} {age}）
                          </span>
                        )}
                      </label>
                      <input type="date" style={inputStyle} value={it.date} onChange={(e) => update(it.key, { date: e.target.value })} />
                    </div>
                    <div>
                      <label style={labelStyle}>見出し</label>
                      <input style={{ ...inputStyle, fontWeight: 600 }} value={it.title} onChange={(e) => update(it.key, { title: e.target.value })} />
                    </div>
                    <div>
                      <label style={labelStyle}>くわしく（なくてもいい）</label>
                      <textarea style={{ ...textareaStyle, minHeight: 64 }} value={it.detail} onChange={(e) => update(it.key, { detail: e.target.value })} />
                    </div>
                    {it.kind === "life" && (
                      <div>
                        <label style={labelStyle}>関係する人</label>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          {people.map((p) => (
                            <button key={p.id} type="button" onClick={() => update(it.key, { people: toggleIn(it.people, p.id) })} style={chipStyle(it.people.includes(p.id), p.color)}>
                              {p.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div>
                      <label style={labelStyle}>印</label>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {tagDefs.map((t) => (
                          <button key={t.id} type="button" onClick={() => update(it.key, { tags: toggleIn(it.tags, t.id) })} style={chipStyle(it.tags.includes(t.id), t.color)}>
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => update(it.key, { on: false })}
                      style={{ background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.76rem", alignSelf: "flex-end", padding: 0 }}
                    >
                      これは残さない
                    </button>
                  </div>
                );
              })}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button type="button" disabled={phase === "saving" || chosen.length === 0 || nobody} onClick={() => void save()} style={{ ...primaryButtonStyle, flex: 2 }}>
                {phase === "saving" ? "登録中…" : nobody ? "だれのか選ぶと残せるよ" : `年表に登録（${chosen.length}件）`}
              </button>
              <button type="button" onClick={() => setPhase("pick")} style={{ ...secondaryButtonStyle, flex: 1 }}>
                選び直す
              </button>
            </div>
          </>
        )}

        {phase === "done" && <p style={{ color: ACCENT, fontSize: "0.92rem" }}>年表に{saved}件残した。年表のタブで見られるよ。</p>}

        {phase !== "edit" && phase !== "saving" && (
          <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, width: "100%", marginTop: 12 }}>
            閉じる
          </button>
        )}
      </div>
    </div>
  );
};

export default ToTimelineSheet;
