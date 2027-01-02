// src/components/kiroku/PastGrowthPage.tsx — 昔の日記から拾った話を見て、まとめて成長に入れる画面（2027-01-02 本人「一回きりで良いんだけど」）
//
// ふさわしいものは、はじめから選んである。押して外して、いちばん下の1回で入る。だれの・文・印は「直す」でその場で。
// 終わりにすると、この画面も入口も出なくなる（domain/pastGrowth.ts）。
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { MARKS, kindsLabel, toggleKid } from "../../domain/growth";
import type { DiaryEntry, GrowthLog } from "../../domain/models";
import { pastCounts, pastLogs, pastRows, readPastFile, type PastEdit, type PastItem, type PastRow } from "../../domain/pastGrowth";
import { useBackClose } from "../../hooks/useBackClose";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { pickDriveFile } from "../../infrastructure/drivePicker";
import { diaryQ, pastGrowthQ } from "../../store/queries";
import { useLive, useLiveOr } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import FullPage from "../FullPage";
import Chip, { Check } from "../PickChip";
import type { GrowthChild } from "../growth/growthParts";
import DiaryPick from "./DiaryPick";
import { syncLooksLater } from "./driveLooks";
import { attachDiaryPhotos, type PhotoJob } from "./pastGrowthPhotos";
import { Kids } from "./RecordFields";
import { diaryPhotosOf, photoProblem } from "./stagedPhotos";
import { LINE, LINE_2, NUM, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, WARN_COLOR, backButtonStyle, errorTextStyle, glass, pickedGold, primaryButtonStyle, secondaryButtonStyle, soft, textareaStyle } from "../uiStyles";

/** ドライブのファイルを探す言葉 */
const FILE_QUERY = "成長記録の候補";
/** 読んだ一覧と、直しかけ。この端末だけに置いて、終わりにしたら消す */
const KEY = "myme.pastGrowth";
type Kept = { items: PastItem[]; edits: Record<string, PastEdit> };

const NO_ENTRIES: DiaryEntry[] = [];
const NO_LOGS: GrowthLog[] = [];
const readKept = (): Kept | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null;
    return v && Array.isArray(v.items) && v.edits && typeof v.edits === "object" ? v : null;
  } catch {
    return null;
  }
};
const writeKept = (v: Kept | null): void => {
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify(v));
    else localStorage.removeItem(KEY);
  } catch {
    /* 控えられなくても、開いている間は使える */
  }
};

const day = (date: string): string => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
const fullDay = (date: string): string => `${date.slice(0, 4)}/${day(date)}`;
const pill: React.CSSProperties = { ...secondaryButtonStyle, border: "none", ...soft, borderRadius: 999, padding: "8px 16px", fontSize: "0.82rem", flexShrink: 0, whiteSpace: "nowrap" };
const plain: React.CSSProperties = { background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.8rem", padding: "10px 4px" };

/** 成長の一覧の上に出す、静かな1行。終わりにしたら出ない */
export const PastGrowthDoor: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const state = useLive(pastGrowthQ).data;
  if (!state || state.done) return null;
  return (
    <button type="button" onClick={onOpen} style={{ display: "flex", alignItems: "center", width: "100%", gap: 8, background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.82rem", padding: "4px 4px 14px", textAlign: "left" }}>
      <span style={{ flex: 1 }}>{state.put.length > 0 ? `昔の日記から入れた ${state.put.length}件` : "昔の日記から拾った成長記録を見る"}</span>
      <span aria-hidden="true">›</span>
    </button>
  );
};

type RowProps = { row: PastRow; children: GrowthChild[]; year?: boolean; shots: string[]; photos: boolean; onChange: (id: string, e: PastEdit) => void };

const sameRow = (a: RowProps, b: RowProps): boolean => a.photos === b.photos && a.onChange === b.onChange && a.children === b.children && a.shots.join() === b.shots.join() && JSON.stringify(a.row) === JSON.stringify(b.row);

/** 何百件も並ぶので、変わった1件だけ描き直す */
const Row = React.memo<RowProps>(({ row, children, year, shots, photos, onChange }) => {
  const onEdit = (e: PastEdit): void => onChange(row.id, e);
  const [open, setOpen] = useState(false);
  const names = row.kids.map((id) => children.find((c) => c.id === id)?.name).filter(Boolean).join("・");
  const [title, ...rest] = row.content.split("\n");
  const noKid = row.kids.length === 0;
  /** はじめから、だれのか分からなかったもの。選んだあとも、直せるように出しておく */
  const [ask] = useState(noKid);
  const why = row.why ?? (row.kept ? "近い日に、もう似た記録がある" : null);
  const pickKids = (kids: string[]): void => onEdit({ kids, on: kids.length > 0 && (noKid || row.on) });
  return (
    <div data-row={row.id} style={{ padding: "11px 0", borderTop: `1px solid ${LINE}` }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
        <button
          type="button"
          role="checkbox"
          aria-checked={row.on}
          disabled={noKid}
          onClick={() => onEdit({ on: !row.on })}
          style={{ flex: 1, minWidth: 0, display: "flex", gap: 11, alignItems: "flex-start", background: "transparent", border: "none", padding: 0, textAlign: "left", color: TEXT_MAIN, font: "inherit" }}
        >
          <span aria-hidden="true" style={{ width: 22, height: 22, marginTop: 1, borderRadius: 999, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", ...(row.on ? pickedGold : { border: `1.5px solid ${LINE_2}`, opacity: noKid ? 0.5 : 1 }) }}>{row.on && <Check size={12} />}</span>
          <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", opacity: row.on || noKid ? 1 : 0.62 }}>
            <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED, marginBottom: 2 }}>
              <span style={NUM}>{year ? fullDay(row.date) : day(row.date)}</span>
              {names && `　${names}`}
              {row.tags.length > 0 && `　${kindsLabel(row.tags)}`}
            </span>
            <span style={{ display: "block", fontSize: "0.92rem", lineHeight: 1.5 }}>{title}</span>
            {!open && rest.length > 0 && <span style={{ display: "block", marginTop: 2, fontSize: "0.8rem", lineHeight: 1.6, color: TEXT_SUB, whiteSpace: "pre-line" }}>{rest.join("\n")}</span>}
          </span>
        </button>
        <button type="button" aria-expanded={open} aria-label={`${title}を直す`} onClick={() => setOpen((v) => !v)} style={{ ...plain, padding: "8px 2px 8px 10px", margin: "-8px 0", flexShrink: 0 }}>
          {open ? "閉じる" : "直す"}
        </button>
      </div>
      {why && <p style={{ margin: "5px 0 0 33px", fontSize: "0.76rem", lineHeight: 1.6, color: row.group === "ask" ? WARN_COLOR : TEXT_MUTED }}>{why}</p>}
      {(open || (row.group === "ask" && ask)) && (
        <div style={{ margin: "9px 0 2px 33px", display: "flex", flexDirection: "column", gap: 11 }}>
          <Kids value={row.kids} children={children} onChange={pickKids} />
          {open && (
            <>
              <textarea aria-label="文（1行目が題）" value={row.content} rows={Math.min(8, Math.max(2, row.content.split("\n").length + 1))} onChange={(e) => onEdit({ content: e.target.value })} style={{ ...textareaStyle, fontSize: "1rem" }} />
              <div role="group" aria-label="印" style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                {MARKS.map((m) => (
                  <Chip key={m.id} many on={row.tags.includes(m.id)} onClick={() => onEdit({ tags: toggleKid(row.tags, m.id, MARKS.map((x) => x.id)) })}>
                    {m.label}
                  </Chip>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {(open || photos) && shots.length > 0 && !noKid && (
        <div role="group" aria-label="一緒に残す写真" style={{ margin: "9px 0 0 33px" }}>
          <DiaryPick photos={shots} size={56} on={(r) => row.photos.includes(r)} onTap={(r) => onEdit({ on: true, photos: row.photos.includes(r) ? row.photos.filter((x) => x !== r) : [...row.photos, r] })} />
        </div>
      )}
    </div>
  );
}, sameRow);

const Card: React.FC<{ title: string; note?: string; rows: PastRow[]; fold?: boolean; right?: React.ReactNode; children: React.ReactNode }> = ({ title, note, rows, fold, right, children }) => {
  const [open, setOpen] = useState(!fold);
  return (
    <section aria-label={title} style={{ ...glass, borderRadius: 18, padding: "4px 14px 6px", marginBottom: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} style={{ flex: 1, display: "flex", alignItems: "baseline", gap: 8, background: "transparent", border: "none", padding: "11px 0", color: TEXT_MAIN, textAlign: "left" }}>
          <span style={{ fontSize: "0.98rem", fontWeight: 600 }}>{title}</span>
          <span style={{ ...NUM, fontSize: "0.78rem", color: TEXT_MUTED }}>{rows.length}件</span>
          <span aria-hidden="true" style={{ marginLeft: "auto", color: TEXT_MUTED, transform: open ? "rotate(90deg)" : "none" }}>›</span>
        </button>
        {open && right}
      </div>
      {open && note && <p style={{ margin: "-4px 0 10px", fontSize: "0.78rem", lineHeight: 1.6, color: TEXT_MUTED }}>{note}</p>}
      {open && children}
    </section>
  );
};

type Props = { children: GrowthChild[]; logs: GrowthLog[]; /** 家族と共有している */ sharing: boolean; onClose: () => void };

const PastGrowthPage: React.FC<Props> = ({ children, logs = NO_LOGS, sharing, onClose }) => {
  const store = useLifeStore();
  const live = useLive(pastGrowthQ);
  const entries = useLiveOr(diaryQ, NO_ENTRIES);
  const [kept, setKept] = useState<Kept | null>(readKept);
  const [photos, setPhotos] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { error, run, saving } = useSaving();
  /** 「入れたよ」の所。入れたら、そこまで戻る */
  const top = useRef<HTMLDivElement>(null);
  useBackClose(true, onClose);

  const state = live.data;
  const edit = useCallback((id: string, e: PastEdit): void => setKept((cur) => cur && { ...cur, edits: { ...cur.edits, [id]: { ...cur.edits[id], ...e } } }), []);
  useEffect(() => writeKept(kept), [kept]);
  const rows = useMemo(() => (kept && state ? pastRows(kept.items, kept.edits, logs, state, children.map((c) => c.id)) : []), [kept, state, logs, children]);
  const shots = useMemo(() => {
    const dates = new Set(rows.map((r) => r.date));
    const near = entries.filter((e) => dates.has(e.date) && (e.photos?.length ?? 0) > 0);
    return new Map([...dates].map((d) => [d, diaryPhotosOf(near, d)]));
  }, [rows, entries]);
  const chosen = rows.filter((r) => r.on);
  const ready = rows.filter((r) => r.group === "ready");
  const years = [...new Set(ready.map((r) => r.date.slice(0, 4)))];
  /** 入れたけれど、選んだ写真がまだ付いていない記録 */
  const waiting = useMemo((): PhotoJob[] => {
    if (!kept || !state) return [];
    const byId = new Map(logs.map((g) => [g.id, g]));
    return state.put.flatMap((id) => {
      const g = byId.get(id);
      const refs = kept.edits[id]?.photos ?? [];
      return g && refs.length > 0 && !g.photos?.length ? [{ id, date: g.date, refs }] : [];
    });
  }, [kept, state, logs]);

  const load = async (): Promise<void> => {
    setBusy("読んでいる…");
    setNote(null);
    try {
      const file = await pickDriveFile(FILE_QUERY);
      if (!file) return;
      const items = readPastFile(await driveService.downloadText(file.id));
      if (!items || items.length === 0) setNote("そのファイルは、成長記録の候補ではないみたい。「成長記録の候補」を選んでね");
      else setKept({ items, edits: kept?.edits ?? {} });
    } catch (e) {
      console.error(e);
      setNote("ドライブを開けなかった。もう一度押してみてね");
    } finally {
      setBusy(null);
    }
  };

  const attach = async (jobs: PhotoJob[]): Promise<void> => {
    setNote(null);
    try {
      const { done, bad } = await attachDiaryPhotos(store, jobs, (n, all) => setBusy(`写真を付けている… ${n + 1} / ${all}`));
      if (bad) setNote(`付けられない写真があったよ。${photoProblem(bad)}`);
      if (done.length > 0) {
        setKept((cur) => cur && { ...cur, edits: { ...cur.edits, ...Object.fromEntries(done.map((id) => [id, { ...cur.edits[id], photos: [] }])) } });
      }
    } catch (e) {
      console.error(e);
      setNote(photoProblem(e));
    } finally {
      setBusy(null);
    }
  };
  const put = async (): Promise<void> => {
    const list = chosen;
    const jobs = list.filter((r) => r.photos.length > 0).map((r) => ({ id: r.id, date: r.date, refs: r.photos }));
    setNote(null);
    if (!(await run(() => store.addPastGrowth(pastLogs(list, Date.now())), "入れられなかった。電波のいい所でもう一度押してみてね（二重には入らないよ）"))) return;
    top.current?.scrollIntoView({ block: "center" });
    if (jobs.length > 0) await attach(jobs);
  };
  const undo = async (): Promise<void> => {
    if (!window.confirm(`昔の日記から入れた${state?.put.length ?? 0}件を、まとめて取り消す？（元の日記と、ほかの成長の記録はそのまま）`)) return;
    if (await run(() => store.undoPastGrowth(), "取り消せなかった。電波のいい所でもう一度押してみてね")) syncLooksLater(store);
  };
  const finish = async (): Promise<void> => {
    if (!window.confirm(state?.put.length ? "終わりにする？ 入れた記録はそのまま残って、この画面はもう出なくなるよ（まとめて取り消すのも、ここまで）" : "何も入れずに終わりにする？ この画面はもう出なくなるよ")) return;
    if (await run(() => store.closePastGrowth(), "終わりにできなかった。もう一度押してみてね")) {
      writeKept(null);
      onClose();
    }
  };

  const many = (g: PastRow["group"]): PastRow[] => rows.filter((r) => r.group === g);
  const list = (items: PastRow[], year = false): React.ReactNode => items.map((r) => <Row key={r.id} row={r} year={year} children={children} shots={shots.get(r.date) ?? []} photos={photos} onChange={edit} />);
  const setAll = (items: PastRow[], on: boolean): void => {
    if (kept) setKept({ ...kept, edits: { ...kept.edits, ...Object.fromEntries(items.map((r) => [r.id, { ...kept.edits[r.id], on }])) } });
  };
  const working = busy !== null || saving;

  return (
    <FullPage
      label="昔の日記から成長へ"
      header={
        <>
          <button type="button" aria-label="戻る" onClick={onClose} style={{ ...backButtonStyle, fontSize: "1.4rem", lineHeight: 1 }}>
            ‹
          </button>
          <h1 style={{ flex: 1, margin: 0, fontSize: "1rem", fontWeight: 600 }}>昔の日記から</h1>
          {rows.length > 0 && (
            <Chip on={photos} onClick={() => setPhotos((v) => !v)}>
              写真も見る
            </Chip>
          )}
        </>
      }
      footer={
        rows.length > 0 && (
          <>
            {note && <p style={{ ...errorTextStyle, margin: "0 0 8px" }}>{note}</p>}
            {error && <p style={{ ...errorTextStyle, margin: "0 0 8px" }}>{error}</p>}
            <p style={{ margin: "0 0 8px", textAlign: "center", fontSize: "0.76rem", color: TEXT_MUTED }}>
              {pastCounts(chosen, children) || "まだ選んでいない"}
              {sharing && chosen.length > 0 && "　sukulogで家族にも見えるよ"}
            </p>
            <button type="button" disabled={working || chosen.length === 0} onClick={() => void put()} style={{ ...primaryButtonStyle, opacity: working || chosen.length === 0 ? 0.6 : 1 }}>
              {busy ?? (saving ? "入れている…" : `選んだ${chosen.length}件を成長に入れる`)}
            </button>
          </>
        )
      }
    >
      {live.loading || !state ? (
        <p style={{ textAlign: "center", color: TEXT_MUTED }}>読み込み中…</p>
      ) : (
        <>
          <div ref={top} />
          {state.put.length > 0 && (
            <div role="status" style={{ ...glass, borderRadius: 18, padding: "14px 16px", marginBottom: 16 }}>
              <p style={{ margin: "0 0 10px", fontSize: "0.95rem" }}>{state.put.length}件を成長に入れたよ</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {waiting.length > 0 && (
                  <button type="button" disabled={working} onClick={() => void attach(waiting)} style={pill}>
                    {busy ?? `残りの写真を付ける（${waiting.reduce((n, j) => n + j.refs.length, 0)}枚）`}
                  </button>
                )}
                <button type="button" disabled={working} onClick={() => void finish()} style={pill}>
                  これで終わり
                </button>
                <button type="button" disabled={working} onClick={() => void undo()} style={plain}>
                  まとめて取り消す
                </button>
              </div>
              {rows.length === 0 && note && <p style={errorTextStyle}>{note}</p>}
              {rows.length === 0 && error && <p style={errorTextStyle}>{error}</p>}
            </div>
          )}
          {!kept ? (
            <div style={{ ...glass, borderRadius: 18, padding: "20px 18px" }}>
              <p style={{ margin: "0 0 16px", fontSize: "0.9rem", lineHeight: 1.8, color: TEXT_SUB }}>拾った一覧は、自分のドライブに置いてある。下を押して、出てきた「{FILE_QUERY}」を選んでね。見て選ぶまで、何も入らないよ。</p>
              <button type="button" disabled={working} onClick={() => void load()} style={primaryButtonStyle}>
                {busy ?? "一覧をひらく"}
              </button>
              {note && <p style={errorTextStyle}>{note}</p>}
            </div>
          ) : rows.length === 0 ? (
            state.put.length === 0 && <p style={{ textAlign: "center", color: TEXT_MUTED }}>出せるものが無かった</p>
          ) : (
            <>
              {many("ask").length > 0 && (
                <Card title="確かめてほしいもの" note="だれのかを押すか、そのままでよければチェックを付けてね。分からないものは、そのままで" rows={many("ask")}>
                  {list(many("ask"), true)}
                </Card>
              )}
              {ready.length > 0 && <p style={{ margin: "4px 4px 10px", fontSize: "0.8rem", lineHeight: 1.7, color: TEXT_MUTED }}>下は、もう選んである。いらないものだけ外してね</p>}
              {years.map((y) => {
                const mine = ready.filter((r) => r.date.startsWith(y));
                const any = mine.some((r) => r.on);
                return (
                  <Card
                    key={y}
                    title={`${y}年`}
                    rows={mine}
                    right={
                      <button type="button" aria-label={`${y}年を${any ? "全部外す" : "全部選ぶ"}`} onClick={() => setAll(mine, !any)} style={{ ...plain, flexShrink: 0 }}>
                        {any ? "全部外す" : "全部選ぶ"}
                      </button>
                    }
                  >
                    {list(mine)}
                  </Card>
                );
              })}
              {many("maybe").length > 0 && (
                <Card fold title="迷ったもの" note="入れたいものだけ押してね" rows={many("maybe")}>
                  {list(many("maybe"), true)}
                </Card>
              )}
              {many("timeline").length > 0 && (
                <Card fold title="年表にもあるもの" note="私の年表にはもうある行事。成長にも残したいものだけ押してね" rows={many("timeline")}>
                  {list(many("timeline"), true)}
                </Card>
              )}
            </>
          )}
          {!state.put.length && (
            <div style={{ textAlign: "center", marginTop: 6 }}>
              <button type="button" disabled={working} onClick={() => void finish()} style={plain}>
                入れずに終わりにする
              </button>
            </div>
          )}
        </>
      )}
    </FullPage>
  );
};

export default PastGrowthPage;
