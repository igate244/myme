// src/components/KorekaraSection.tsx — これから＝家族の流れる年表（2026-12-20 作り直し）
//
// 1年＝1段を縦に並べ（同日に横スワイプから縦へ、本人の指定）、家族の年齢・学年と、入学・成人式などの節目（誕生日から自動）を出す。
// やりたいこと・未来への手紙はその年の列に置く。日付のないやりたいことは最後の「いつか」列。
// 家族の丸いアイコンで、その人だけにできる（だれとも決めていないものは全員に出る）。
// データは今までの表（bucketList / legacies）のまま。前の縦1本の並び（12-19版）は keep/before-korekara-jibun ブランチ。
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import { bucketDate, isFutureFor, targetLabel, type FutureEntry } from "../domain/future";
import { buildLifeline, type Milestone } from "../domain/lifeline";
import type { BucketItem, BucketItemInput, LegacyItem, LegacyItemInput } from "../domain/models";
import { useBackClose } from "../hooks/useBackClose";
import { takeNewIntent, type OpenFn } from "../navigation";
import PersonRow, { ALL } from "./PersonRow";
import { CALM_VISION } from "./korekara/Lifeline";
import Lifeline, { lifelineId } from "./korekara/Lifeline";
import MonthPlanCard from "./korekara/MonthPlanCard";
import { targetMonth } from "../domain/monthPlan";
import { useGeminiKey } from "./ai/useGeminiKey";
import { leftText } from "./korekara/FutureRow";
import { BucketEditor, LetterEditor } from "./korekara/FutureEditors";
import { useFuture } from "./korekara/useFuture";
import { useFamily } from "./kiroku/useFamily";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  fixedHeaderStyle,
  pageTitleStyle,
  cardLabelStyle,
  menuButtonStyle,
  modalOverlayStyle,
  modalContentStyle,
  inputStyle,
  primaryButtonStyle,
  ACCENT,
  LINE_2,
  errorTextStyle,
  secondaryButtonStyle,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
} from "./uiStyles";

/** 目標日（希望日）に対して、できた日（実績）。差の日数も（2026-12-22） */
const dayDiff = (a: string, b: string): number => Math.round((new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 86400000);
const fmt = (d: string): string => d.replaceAll("-", "/");
const PlanVsActual: React.FC<{ target?: string; done?: string }> = ({ target, done }) => {
  if (!target && !done) return null;
  const diff = target && done ? dayDiff(target, done) : null;
  return (
    <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginTop: 2 }}>
      {target ? `目標 ${fmt(target)}` : "目標なし"}
      {"　→　"}
      {done ? `できた ${fmt(done)}` : "できた日なし"}
      {diff !== null && <span style={{ marginLeft: 6, color: diff <= 0 ? ACCENT : TEXT_SUB }}>{diff === 0 ? "（ぴったり）" : diff < 0 ? `（${-diff}日早く）` : `（${diff}日遅れ）`}</span>}
    </span>
  );
};

type Editing = { kind: "bucket"; item: BucketItem | null; deadline?: string } | { kind: "letter"; item: LegacyItem | null } | null;

const KorekaraSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const family = useFamily();
  const future = useFuture(family);
  const [who, setWho] = useState(ALL);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(() => (takeNewIntent("bucket") ? { kind: "bucket", item: null } : takeNewIntent("letter") ? { kind: "letter", item: null } : null));
  useBackClose(editing !== null, () => setEditing(null));
  const [openKey, setOpenKey] = useState<string | null>(null);
  // 作戦会議は見出しの右端のボタンから開く（2026-12-22 本人の指定：目立ちすぎ・最初から開いているのをやめる）。
  // 月初め（1〜10日）と月末（25日〜、次の月の分）にまだ回していなければ目立たせ、回したら控えめに。
  const { key: geminiKey } = useGeminiKey();
  const [planOpen, setPlanOpen] = useState(false);
  const [planMonth, setPlanMonth] = useState<string | null>(null);
  useBackClose(planOpen, () => setPlanOpen(false));
  useEffect(() => {
    if (planOpen) return;
    store.getMonthPlan().then(
      (p) => setPlanMonth(p?.month ?? null),
      (e: unknown) => console.error(e),
    );
  }, [store, planOpen]);
  const dayOfMonth = Number(future.today.slice(8, 10));
  const planDue = planMonth !== targetMonth(future.today) && (dayOfMonth <= 10 || dayOfMonth >= 25);

  const thisYear = Number(future.today.slice(0, 4));
  // できたやりたいことも年表に残す（✓で薄く）。印を押して「できた」にしても消えないように
  const doneEntries = useMemo<FutureEntry[]>(
    () =>
      future.buckets
        .filter((b) => b.status === "done")
        .map((b) => ({
          kind: "bucket" as const,
          id: `bucket-${b.id}`,
          date: bucketDate(b, family.people) ?? b.doneDate,
          title: b.title,
          people: b.people ?? [],
          note: b.target ? targetLabel(b.target, family.people) : undefined,
          item: b,
        })),
    [future.buckets, family.people],
  );
  // 年表には日付のある「まだ」のものだけ。できたもの・日付のないもの（いつか）は上の入口2行から開く（2026-12-22 本人の選択）
  const forWho = (e: FutureEntry): boolean => (e.kind === "bucket" || e.kind === "letter") && (who === ALL || isFutureFor(e, who));
  const shown = useMemo(() => future.entries.filter((e) => forWho(e) && !(e.kind === "bucket" && !e.date)), [future.entries, who]); // eslint-disable-line react-hooks/exhaustive-deps
  const somedayList = useMemo(() => future.entries.filter((e) => forWho(e) && e.kind === "bucket" && !e.date), [future.entries, who]); // eslint-disable-line react-hooks/exhaustive-deps
  const doneList = useMemo(
    () => doneEntries.filter(forWho).sort((a, b) => ((b.item as BucketItem | undefined)?.doneDate ?? b.date ?? "").localeCompare((a.item as BucketItem | undefined)?.doneDate ?? a.date ?? "")),
    [doneEntries, who], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [listOpen, setListOpen] = useState<"someday" | "done" | null>(null);
  useBackClose(listOpen !== null, () => setListOpen(null));
  const lifePeople = useMemo(() => (who === ALL ? family.people : family.people.filter((p) => p.id === who)), [family.people, who]);
  // 自分が100歳になる年まで並べる（2026-12-22 本人の指定）。生年がなければ20年先まで
  const selfBirthYear = Number(family.people.find((p) => p.id === "self")?.birthDate?.slice(0, 4)) || 0;
  const span = selfBirthYear ? Math.max(20, selfBirthYear + 100 - thisYear) : 20;
  const columns = useMemo(() => buildLifeline(lifePeople, shown, thisYear, span), [lifePeople, shown, thisYear, span]);
  /** これから来る節目（近い順に3つ） */
  const next = useMemo(() => {
    const list: Array<Milestone & { name: string; color: string }> = [];
    for (const c of columns)
      for (const r of c.rows)
        for (const m of r.milestones) if (m.date >= future.today) list.push({ ...m, name: r.person.name, color: family.people.find((p) => p.id === r.person.id)?.color ?? TEXT_SUB });
    return list.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  }, [columns, future.today, family.people]);
  const doneCount = future.buckets.filter((b) => b.status === "done").length;
  const sealed = future.letters.filter((l) => !l.openDate).length;
  const defaultPeople = who === ALL ? ["self"] : who === "self" ? ["self"] : ["self", who];

  const openEntry = (e: FutureEntry): (() => void) | undefined => {
    if (e.kind === "bucket") return () => setEditing({ kind: "bucket", item: e.item as BucketItem });
    if (e.kind === "letter") return () => setEditing({ kind: "letter", item: e.item as LegacyItem });
    if (e.kind === "review") return () => onOpen("jibun");
    return undefined;
  };

  /** やりたいことの状態を ✧まだ → ✦やっている → ✓できた → ✧まだ と切りかえる */
  // 「できた」にするときは、できた日を聞く（初期値は今日。2026-12-22）
  const [donePrompt, setDonePrompt] = useState<{ item: BucketItem; date: string } | null>(null);
  useBackClose(donePrompt !== null, () => setDonePrompt(null));
  const writeStatus = (b: BucketItem, status: BucketItem["status"], doneDate?: string): void => {
    if (!user) return;
    const input: BucketItemInput = {
      title: b.title,
      status,
      category: b.category,
      deadline: b.deadline,
      detail: b.detail,
      doneDate: status === "done" ? doneDate ?? future.today : undefined,
      checklist: b.checklist,
      people: b.people,
      target: b.target,
    };
    store
      .updateBucketItem(user.uid, b.id, input)
      .then(() => future.reload())
      .catch((err: unknown) => {
        console.error(err);
        setError("状態を変えられなかった");
      });
  };
  const cycleStatus = (e: FutureEntry): void => {
    const b = e.item as BucketItem | undefined;
    if (!user || e.kind !== "bucket" || !b) return;
    const status = b.status === "want" ? "doing" : b.status === "doing" ? "done" : "want";
    if (status === "done") {
      setDonePrompt({ item: b, date: future.today });
      return;
    }
    writeStatus(b, status);
  };

  /** 「次の節目」を押したら、その年へ流して開く */
  const jumpTo = (year: string): void => {
    setOpenKey(year);
    requestAnimationFrame(() => document.getElementById(lifelineId(year))?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const run = async (fn: () => Promise<unknown>): Promise<void> => {
    if (!user) return;
    setSaving(true);
    try {
      await fn();
      setEditing(null);
      await future.reload();
      setError(null);
    } catch (e) {
      console.error(e);
      setError("保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  const saveBucket = (input: BucketItemInput, item: BucketItem | null): void => void run(() => (item ? store.updateBucketItem(user!.uid, item.id, input) : store.addBucketItem(user!.uid, input)));
  const saveLetter = (input: LegacyItemInput, item: LegacyItem | null): void => void run(() => (item ? store.updateLegacyItem(user!.uid, item.id, input) : store.addLegacyItem(user!.uid, input)));

  return (
    <div style={outerStyle}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: CALM_VISION ? 8 : 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <h1 style={pageTitleStyle}>VISION</h1>
            <span style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>家族の未来年表</span>
            {geminiKey && (
              <button
                type="button"
                onClick={() => setPlanOpen(true)}
                style={{
                  marginLeft: "auto",
                  alignSelf: "center",
                  flexShrink: 0,
                  padding: "5px 12px",
                  borderRadius: 999,
                  fontSize: "0.78rem",
                  fontWeight: planDue ? 700 : 500,
                  border: `1px solid ${planDue ? ACCENT : LINE_2}`,
                  background: planDue ? ACCENT : "transparent",
                  color: planDue ? "#1a160f" : TEXT_SUB,
                }}
              >
                {planDue ? `${Number(targetMonth(future.today).slice(5, 7))}月の作戦会議` : "作戦会議"}
              </button>
            )}
          </div>
          <PersonRow people={family.people} value={who} onChange={setWho} calm={CALM_VISION} />
        </div>
      </div>

      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 150, minWidth: 0 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <button type="button" onClick={() => setEditing({ kind: "bucket", item: null })} style={{ ...secondaryButtonStyle, flex: 1 }}>
              ＋ やりたいこと
            </button>
            <button type="button" onClick={() => setEditing({ kind: "letter", item: null })} style={{ ...secondaryButtonStyle, flex: 1 }}>
              ＋ 未来への手紙
            </button>
          </div>

          {!future.loaded || !family.loaded ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : (
            <>
              {next.length > 0 && (
                <section style={{ marginBottom: 16 }}>
                  <span style={cardLabelStyle}>次の節目</span>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {next.map((m) => (
                      <button
                        type="button"
                        key={`${m.name}-${m.label}`}
                        onClick={() => jumpTo(m.date.slice(0, 4))}
                        style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.88rem", background: "transparent", border: "none", padding: "2px 0", width: "100%", textAlign: "left" }}
                      >
                        {!CALM_VISION && <span style={{ width: 8, height: 8, borderRadius: 999, background: m.color, flexShrink: 0 }} />}
                        <span style={{ color: TEXT_MAIN, flex: 1, minWidth: 0 }}>
                          {m.name} {m.label}
                        </span>
                        <span style={{ color: TEXT_SUB, fontSize: "0.78rem", whiteSpace: "nowrap" }}>
                          {Number(m.date.slice(0, 4))}年{Number(m.date.slice(5, 7))}月・{leftText(m.date, future.today)} ›
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <div style={{ display: "flex", flexDirection: "column", marginBottom: 14, borderTop: `1px solid ${LINE_2}` }}>
                {(
                  [
                    ["someday", "いつか", somedayList.length],
                    ["done", "できた", doneList.length],
                  ] as const
                ).map(([k, label, n]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setListOpen(k)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      background: "transparent",
                      border: "none",
                      borderBottom: `1px solid ${LINE_2}`,
                      padding: "9px 2px",
                      color: TEXT_MAIN,
                      fontSize: "0.88rem",
                      textAlign: "left",
                    }}
                  >
                    <span style={{ flex: 1 }}>{label}</span>
                    <span style={{ color: TEXT_SUB, fontSize: "0.8rem" }}>{n}件 ›</span>
                  </button>
                ))}
              </div>
              <Lifeline
                columns={columns}
                people={family.people}
                thisYear={thisYear}
                today={future.today}
                openKey={openKey}
                onOpenKey={setOpenKey}
                onStatus={cycleStatus}
                onOpen={openEntry}
                onAdd={(year) => setEditing({ kind: "bucket", item: null, deadline: year === null ? undefined : `${year}-12-31` })}
              />
              <p style={{ fontSize: "0.72rem", color: TEXT_MUTED, margin: "2px 0 0" }}>年を押すとその年が開く。右上の＋でその年にやりたいことを足せる。年齢はその年の誕生日を過ぎたあとの歳。</p>
            </>
          )}

          <div style={{ marginTop: 24 }}>
            <span style={cardLabelStyle}>一覧でくわしく見る</span>
            <button type="button" onClick={() => onOpen("korekara", "bucketList")} style={menuButtonStyle}>
              <span>やりたいこと一覧</span>
              <span style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>できたこと {doneCount}件 ›</span>
            </button>
            <button type="button" onClick={() => onOpen("korekara", "legacy")} style={menuButtonStyle}>
              <span>手紙の一覧</span>
              <span style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>{sealed > 0 ? `ひらく日なし ${sealed}通 ›` : "›"}</span>
            </button>
          </div>
        </div>
      </div>

      {listOpen && (
        <div style={modalOverlayStyle} onClick={() => setListOpen(null)}>
          <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: "0 0 10px", fontSize: "1rem", color: TEXT_MAIN }}>{listOpen === "someday" ? `いつか（${somedayList.length}件）` : `できた（${doneList.length}件）`}</h3>
            {(listOpen === "someday" ? somedayList : doneList).length === 0 ? (
              <p style={{ fontSize: "0.84rem", color: TEXT_MUTED }}>{listOpen === "someday" ? "日付を決めていないやりたいことはまだない" : "できたことはまだない"}</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column" }}>
                {(listOpen === "someday" ? somedayList : doneList).map((e) => {
                  const b = e.item as BucketItem | undefined;
                  const st = b?.status ?? "want";
                  return (
                    <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 6, borderBottom: `1px solid ${LINE_2}` }}>
                      <button
                        type="button"
                        onClick={() => cycleStatus(e)}
                        aria-label="状態を切りかえる"
                        style={{ background: "transparent", border: "none", width: 30, padding: "8px 0", color: st === "done" ? TEXT_MUTED : st === "doing" ? ACCENT : TEXT_SUB, fontSize: "0.95rem" }}
                      >
                        {st === "done" ? "✓" : st === "doing" ? "✦" : "✧"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const fn = openEntry(e);
                          setListOpen(null);
                          if (fn) setTimeout(fn, 60);
                        }}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          textAlign: "left",
                          background: "transparent",
                          border: "none",
                          padding: "9px 0",
                          color: TEXT_MAIN,
                          fontSize: "0.88rem",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {e.title}
                        {listOpen === "done" && <PlanVsActual target={b?.deadline} done={b?.doneDate} />}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            <p style={{ fontSize: "0.68rem", color: TEXT_MUTED, margin: "8px 0 0" }}>印を押すと ✧まだ → ✦やっている → ✓できた。名前を押すと直せる。</p>
            <button type="button" onClick={() => setListOpen(null)} style={{ ...secondaryButtonStyle, width: "100%", marginTop: 10 }}>
              閉じる
            </button>
          </div>
        </div>
      )}

      {planOpen && (
        <div style={modalOverlayStyle} onClick={() => setPlanOpen(false)}>
          <div style={{ ...modalContentStyle, padding: 12 }} onClick={(e) => e.stopPropagation()}>
            <MonthPlanCard
              today={future.today}
              columns={buildLifeline(
                family.people,
                future.entries.filter((e) => e.kind === "bucket" || e.kind === "letter"),
                thisYear,
              )}
              onAdded={() => void future.reload()}
            />
            <button type="button" onClick={() => setPlanOpen(false)} style={{ ...secondaryButtonStyle, width: "100%" }}>
              閉じる
            </button>
          </div>
        </div>
      )}

      {donePrompt && (
        <div style={modalOverlayStyle} onClick={() => setDonePrompt(null)}>
          <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: "0 0 4px", fontSize: "1rem", color: TEXT_MAIN }}>できた！</h3>
            <p style={{ margin: "0 0 10px", fontSize: "0.86rem", color: TEXT_SUB }}>{donePrompt.item.title}</p>
            <label style={{ display: "block", fontSize: "0.78rem", color: TEXT_MUTED, marginBottom: 4 }}>
              できた日{donePrompt.item.deadline ? `（目標 ${fmt(donePrompt.item.deadline)}）` : ""}
            </label>
            <input type="date" value={donePrompt.date} onChange={(e) => setDonePrompt({ ...donePrompt, date: e.target.value })} style={{ ...inputStyle, marginBottom: 12 }} />
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  writeStatus(donePrompt.item, "done", donePrompt.date || future.today);
                  setDonePrompt(null);
                }}
                style={{ ...primaryButtonStyle, flex: 2 }}
              >
                できたにする
              </button>
              <button type="button" onClick={() => setDonePrompt(null)} style={{ ...secondaryButtonStyle, flex: 1 }}>
                やめる
              </button>
            </div>
          </div>
        </div>
      )}

      {editing?.kind === "bucket" && (
        <BucketEditor
          item={editing.item}
          people={family.people}
          defaultPeople={defaultPeople}
          defaultDeadline={editing.deadline}
          today={future.today}
          saving={saving}
          onSave={(input) => saveBucket(input, editing.item)}
          onDelete={editing.item ? () => void run(() => store.deleteBucketItem(user!.uid, editing.item!.id)) : undefined}
          onClose={() => setEditing(null)}
          onAddToTimeline={async (v) => {
            if (!user) throw new Error("not signed in");
            await store.addLifeLog(user.uid, { date: v.date, title: v.title, detail: v.detail, tags: [], people: v.people });
          }}
        />
      )}
      {editing?.kind === "letter" && (
        <LetterEditor
          item={editing.item}
          people={family.people}
          defaultPeople={defaultPeople}
          today={future.today}
          saving={saving}
          onSave={(input) => saveLetter(input, editing.item)}
          onDelete={editing.item ? () => void run(() => store.deleteLegacyItem(user!.uid, editing.item!.id)) : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};

export default KorekaraSection;
