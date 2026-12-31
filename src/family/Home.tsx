// src/family/Home.tsx — 家族用アプリの本体：タイムラインと写真、しぼる、大きく見る、ひとこと、＋で残す
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { NO_FILTER, buildGrowth, driveViewUrl, filterLogs, filterWorks, gradeOf, isMovie, kidsOf, kindsOf, logNendo, logWork, nendosOf, photoGroups, photosOf, writtenBy, type GrowthFilter, type Work } from "../domain/growth";
import type { GrowthLog } from "../domain/models";
import FullPage from "../components/FullPage";
import DayWorks from "../components/growth/DayWorks";
import GrowthFeed, { NendoHead, gradesText } from "../components/growth/GrowthFeed";
import PhotoWall from "../components/growth/PhotoWall";
import WorkPage from "../components/growth/WorkPage";
import { NameDot, WordInput, WordList } from "../components/growth/Words";
import { KidLine } from "../components/growth/Kids";
import { PhotoSourceContext, dayText, kidsIn, type GrowthChild, type WorksEntry } from "../components/growth/growthParts";
import PhotoPager from "../components/hibi/PhotoPager";
import { ACCENT, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, SURFACE_2, contentMaxWidth, fixedHeaderStyle, glass, outerStyle, scrollAreaStyle, sectionTitleStyle, soft } from "../components/uiStyles";
import { useBackClose } from "../hooks/useBackClose";
import { useKeyboardClass } from "../hooks/useKeyboardClass";
import { formatExactAge, getTodayString } from "../utils/dateUtils";
import { newId } from "../utils/id";
import AddPage, { readDraft, type Adding } from "./AddPage";
import { FAMILY_APP } from "./config";
import { mayEdit, newSince } from "./data";
import { getKv, setKv, wipe, type Job } from "./local";
import { useFamilyPhotos } from "./photos";
import { AddButton, Mark, Pick, Sheet, bigButton, quietButton, roundButton, small } from "./ui";
import type { FamilyData } from "./useFamilyData";

/** しぼる時の言葉。作品の種類と、文の記録の印 */
const WORK_TAGS = [{ id: "art", label: "絵" }, { id: "craft", label: "工作" }, { id: "writing", label: "作文" }];
const LOG_TAGS = [{ id: "dialogue", label: "ことば" }, { id: "skill", label: "できた" }, { id: "event", label: "行事" }, { id: "daily", label: "日常" }];

/** その印の付いたものがあるか（写真のページで、選べるしぼりこみを決める） */
const hasTag = (id: string, works: Work[], logs: GrowthLog[]): boolean => works.some((w) => kindsOf(w).includes(id)) || logs.some((g) => (g.tags as string[]).includes(id));

const Home: React.FC<{ data: FamilyData; email: string | null }> = ({ data, email }) => {
  const { view: v, queue } = data;
  const { logout } = useAuth();
  useKeyboardClass();
  const photos = useFamilyPhotos(data.version);
  const today = getTodayString();
  const [mode, setMode] = useState<"line" | "photos">("line");
  const [filter, setFilter] = useState<GrowthFilter>(NO_FILTER);
  const [sheet, setSheet] = useState<"filter" | "me" | null>(null);
  /** 残す・直す画面を開いている */
  const [adding, setAdding] = useState<Adding | null>(null);
  const [bundle, setBundle] = useState<string | null>(null);
  const [workId, setWorkId] = useState<string | null>(null);
  /** タイムラインで動画を押して開いた */
  const [play, setPlay] = useState(false);
  const [zoom, setZoom] = useState<{ refs: string[]; start: number } | null>(null);
  const [log, setLog] = useState<GrowthLog | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** 前に「あたらしく入った」を見た時刻。はじめて開いた時は、今から */
  const [seen, setSeen] = useState<number | null>(null);
  const [fresh, setFresh] = useState<{ works: string[]; logs: string[] } | null>(null);

  useEffect(() => {
    void getKv<number>("seen").then((t) => {
      setSeen(t ?? Date.now());
      if (t === null) void setKv("seen", Date.now());
    });
  }, []);

  const works = v?.works;
  const logs = v?.logs;
  const children = useMemo(() => v?.children ?? [], [v]);
  /** 写真の付いた文の記録。写真のページにも出て、作品と同じ画面で大きく見る */
  const shotLogs = useMemo(() => (logs ?? []).filter((g) => photosOf(g).length > 0), [logs]);
  const wall = useMemo(() => photoGroups(works ?? [], shotLogs, filter), [works, shotLogs, filter]);
  const groups = useMemo(() => buildGrowth(logs ?? [], works ?? [], children, filter), [logs, works, children, filter]);
  const news = useMemo(() => (v && seen !== null ? newSince(v, seen) : { works: [], logs: [] }), [v, seen]);
  const newGroups = useMemo(
    () => (fresh ? buildGrowth((logs ?? []).filter((g) => fresh.logs.includes(g.id)), (works ?? []).filter((w) => fresh.works.includes(w.id)), []) : []),
    [fresh, logs, works],
  );
  const entry = useMemo(() => [...newGroups, ...groups].flatMap((g) => g.entries).find((e): e is WorksEntry => e.key === bundle && e.type === "works") ?? null, [newGroups, groups, bundle]);
  const inOrder = useMemo(() => wall.flatMap((g) => g.works), [wall]);
  const around = workId === null ? [] : inOrder.some((w) => w.id === workId) ? inOrder : [...(works ?? []), ...shotLogs.map(logWork)].filter((w) => w.id === workId);

  const closeNews = (): void => {
    setFresh(null);
    const now = Date.now();
    setSeen(now);
    void setKv("seen", now);
  };
  useBackClose(fresh !== null, closeNews);
  useBackClose(sheet !== null, () => setSheet(null));
  useBackClose(log !== null, () => setLog(null));
  useBackClose(entry !== null, () => setBundle(null));
  useBackClose(around.length > 0, () => setWorkId(null));
  useBackClose(zoom !== null, () => setZoom(null));

  const child = children.find((c) => c.id === filter.child);
  const shown = child ? [child] : children;
  const narrowed = filter.tag !== null || filter.nendo !== null;
  const count = news.works.length + news.logs.length;
  const nothing = mode === "photos" ? wall.length === 0 : groups.length === 0;
  const empty = v !== null && v.works.length === 0 && v.logs.length === 0;

  /** 残した・直した・消したら、開いている大きい画面は閉じてよいものだけ閉じる */
  const save = async (path: string, body: unknown): Promise<void> => {
    if (!(await data.change("PUT", path, body))) throw new Error("残せなかった");
    setAdding(null);
    setLog(null);
  };
  const remove = async (path: string): Promise<void> => {
    if (!(await data.change("DELETE", path))) throw new Error("消せなかった");
    setAdding(null);
    setLog(null);
    setWorkId(null);
  };
  const add = async (jobs: Job[]): Promise<void> => {
    await data.add(jobs);
    // 送り直しで分けた時は、前の控えを残さない
    if (adding && "again" in adding && !jobs.some((j) => j.id === adding.again.id)) await data.drop(adding.again.id);
    setAdding(null);
    setMode("line");
    setFilter((f) => ({ ...NO_FILTER, child: jobs.some((j) => kidsOf(j.work).includes(f.child ?? "")) ? f.child : null }));
    window.scrollTo(0, 0);
  };
  const addWord = async (w: Work, text: string): Promise<boolean> => {
    const ok = await data.change("POST", "words", { id: newId(), workId: w.id, text });
    setError(ok ? null : "送れなかった。電波のいい所で、もう一度やってみてね");
    return ok;
  };
  const openWork = (w: Work): void => {
    // ドライブで開く動画は、そのままドライブも開く（戻ってくると記録が出ている）
    const p = w.photos[0];
    if (p?.drive) window.open(driveViewUrl(p.drive), "_blank", "noopener");
    setPlay(isMovie(p));
    setWorkId(w.id);
  };
  const openLog = (g: GrowthLog): void => (photosOf(g).length > 0 ? openWork(logWork(g)) : setLog(g));
  const openWorks = (e: WorksEntry): void => (e.works.length === 1 ? openWork(e.works[0]) : setBundle(e.key));

  return (
    <PhotoSourceContext.Provider value={photos}>
      <div style={outerStyle}>
        <header style={fixedHeaderStyle}>
          <div style={{ width: "100%", maxWidth: contentMaxWidth }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: "2.6rem" }}>
              <h1 style={{ flex: 1, minWidth: 0, margin: 0, fontSize: "min(1.3rem, 6.2vw)", fontWeight: 600, letterSpacing: "0.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{FAMILY_APP.name}</h1>
              {v && !empty && (
                <button type="button" onClick={() => setSheet("filter")} style={{ ...roundButton, ...(narrowed ? { ...soft, borderColor: "transparent", fontWeight: 600 } : {}) }}>
                  {narrowed ? "しぼってる" : "しぼる"}
                </button>
              )}
              {v && (
                <button type="button" aria-label="私のこと" onClick={() => setSheet("me")} style={{ background: "none", border: "none", padding: 0, flexShrink: 0 }}>
                  <NameDot name={v.me.name} />
                </button>
              )}
            </div>
            {children.length > 0 && <ChildRow list={children} value={filter.child} today={today} ages={empty} onChange={(id) => setFilter((f) => ({ ...f, child: id }))} />}
          </div>
        </header>

        <main style={scrollAreaStyle}>
          <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: "calc(6rem + env(safe-area-inset-bottom))", minWidth: 0 }}>
            <Sending data={data} onFix={(again) => setAdding({ again })} />
            {!v ? (
              <div style={{ textAlign: "center", marginTop: 72 }}>
                <p style={small}>{data.offline ? "読み込めなかった。電波のいい所で、もう一度ためしてね" : "読み込み中…"}</p>
                {data.offline && (
                  <button type="button" onClick={() => void data.reload()} style={{ ...roundButton, marginTop: 14 }}>
                    もう一度
                  </button>
                )}
              </div>
            ) : empty ? (
              <div style={{ textAlign: "center", padding: "72px 8px 0" }}>
                <span style={{ display: "inline-block", opacity: 0.85 }}>
                  <Mark size={84} />
                </span>
                <p style={{ fontSize: "1.14rem", fontWeight: 600, margin: "20px 0 6px" }}>まだ 記録が ないよ</p>
                <p style={{ margin: 0, color: TEXT_SUB, lineHeight: 1.8 }}>{children.length > 0 ? "右下の ＋ から、写真も できごとも\nここに ためていこう" : "子どもの名前が まだ入っていないよ"}</p>
              </div>
            ) : (
              <>
                {data.notReady && (v.works.length > 0 || shotLogs.length > 0) && (
                  <p role="status" style={{ ...glass, borderRadius: 16, padding: "13px 16px", margin: "0 0 14px", fontSize: "0.88rem", lineHeight: 1.7 }}>
                    {data.notReady === "owner" ? "写真を出すには、MYME の「子どもの成長」→「共有」で「用意する」を押してね。済んだら、ここに戻ると出るよ" : "写真は、まだ用意しているところ。もう少し待ってね"}
                  </p>
                )}
                {data.offline && <p style={{ ...small, margin: "0 2px 10px" }}>電波が無いみたい。前に見た分を出しているよ</p>}
                <div role="group" aria-label="見せ方" style={{ display: "flex", background: SURFACE_2, borderRadius: 999, padding: 4, marginBottom: 14 }}>
                  {([["line", "タイムライン"], ["photos", "写真"]] as const).map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={mode === id} onClick={() => {
                      setMode(id);
                      // 写真だけのページに、写真の無い印のしぼりこみは無い
                      if (id === "photos" && filter.tag && !WORK_TAGS.some((t) => t.id === filter.tag) && !hasTag(filter.tag, works ?? [], shotLogs)) setFilter((f) => ({ ...f, tag: null }));
                    }} style={{ flex: 1, border: "none", borderRadius: 999, minHeight: "2.5rem", fontSize: "0.92rem", fontWeight: 600, ...(mode === id ? soft : { background: "transparent", color: TEXT_MUTED }) }}>
                      {label}
                    </button>
                  ))}
                </div>
                {count > 0 && (
                  <button type="button" onClick={() => setFresh({ works: news.works.map((w) => w.id), logs: news.logs.map((g) => g.id) })} style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center", gap: 10, border: "none", borderRadius: 16, minHeight: "3rem", padding: "8px 16px", marginBottom: 14, fontSize: "0.94rem", ...soft }}>
                    <span>あたらしく入った {count}点</span>
                    <span>見る ›</span>
                  </button>
                )}
                {nothing ? (
                  <p style={{ textAlign: "center", color: TEXT_MUTED, padding: "40px 12px", lineHeight: 1.8 }}>{narrowed || filter.child ? "これに合うものは、まだないよ" : "写真は、まだないよ"}</p>
                ) : mode === "line" ? (
                  <GrowthFeed plain groups={groups} shown={shown} children={children} today={today} onLog={openLog} onWorks={openWorks} />
                ) : (
                  wall.map((g, i) => (
                    <section key={g.nendo ?? "none"}>
                      <NendoHead nendo={g.nendo} grades={gradesText(shown, g.nendo)} count={`${g.works.length}点`} first={i === 0} />
                      <PhotoWall works={g.works} children={children} dots={filter.child === null && children.length > 1} onOpen={openWork} />
                    </section>
                  ))
                )}
              </>
            )}
          </div>
        </main>

        {v && children.length > 0 && <AddButton label="成長に残す" onClick={() => void readDraft().then((draft) => setAdding({ draft }))} />}

        {fresh && (
          <FullPage label="あたらしく入ったもの" header={<><Close onClick={closeNews} /><h1 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 600 }}>あたらしく入ったもの</h1></>}>
            <GrowthFeed plain groups={newGroups} shown={children} children={children} today={today} onLog={openLog} onWorks={openWorks} />
          </FullPage>
        )}
        {log && <LogPage log={log} kids={kidsIn(children, log)} onEdit={v && !v.sending.has(log.id) && (v.owner || v.mineLogs.has(log.id)) ? () => setAdding({ edit: { log } }) : undefined} onClose={() => setLog(null)} />}
        {entry && <DayWorks entry={entry} children={children} onOpen={openWork} onClose={() => setBundle(null)} />}
        {around.length > 0 && workId && v && (
          <WorkPage
            works={around}
            id={workId}
            play={play}
            children={children}
            onMove={(id) => { setError(null); setWorkId(id); }}
            onZoom={(w, start) => {
              const shots = w.photos.filter((p) => !isMovie(p));
              setZoom({ refs: shots.map((p) => p.ref), start: Math.max(0, shots.indexOf(w.photos[start])) });
            }}
            canEdit={(w) => mayEdit(v, w)}
            onEdit={(w) => { setError(null); setAdding({ edit: w.log ? { log: w.log } : { work: w } }); }}
            onClose={() => setWorkId(null)}
            extra={(w) => (
              <>
                <WordList words={v.words.get(w.id) ?? []} onDelete={(x) => void data.change("DELETE", `words/${x.id}`).then((ok) => setError(ok ? null : "消せなかった。もう一度やってみてね"))} />
                {error && <p role="alert" style={{ color: "#e5786d", fontSize: "0.86rem" }}>{error}</p>}
              </>
            )}
            // 送っている途中の作品には、まだ書けない
            footer={(w) => (w.photos.some((p) => p.ref.startsWith("job:")) ? <p style={{ ...small, margin: 0, textAlign: "center" }}>送っている途中だよ</p> : <WordInput key={w.id} onAdd={(text) => addWord(w, text)} />)}
          />
        )}
        {zoom && <PhotoPager refs={zoom.refs} start={zoom.start} thumb={photos.thumb} full={photos.full} onClose={() => setZoom(null)} />}
        {adding && v && (
          <AddPage
            children={children}
            childId={filter.child}
            now={adding}
            onAdd={add}
            onEdit={save}
            onDelete={"edit" in adding ? () => remove("log" in adding.edit ? `logs/${adding.edit.log.id}` : `works/${adding.edit.work.id}`) : undefined}
            deleteNote={v.owner ? "ほかのみんなの画面と、MYME からも消えるよ" : "ほかのみんなの画面からも消えるよ"}
            onClose={() => setAdding(null)}
          />
        )}
        {sheet === "filter" && v && <FilterSheet filter={filter} works={v.works} logs={v.logs} child={child} photosOnly={mode === "photos"} onChange={setFilter} onClose={() => setSheet(null)} />}
        {sheet === "me" && v && (
          <Sheet label="私のこと" onClose={() => setSheet(null)}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
              <NameDot name={v.me.name} size="3rem" />
              <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                <span style={{ display: "block", fontWeight: 600, fontSize: "1.05rem" }}>{v.me.name}</span>
                <span style={small}>{email}</span>
              </span>
            </div>
            <p style={{ ...small, margin: "0 0 18px" }}>ここに出ているのは、招待された家族だけが見られるよ。残した記録とひとことは、みんなに見える。</p>
            <button
              type="button"
              onClick={() => {
                if (queue.left > 0 && !window.confirm("まだ送っていない記録があるよ。ログアウトすると消える。それでもする？")) return;
                void wipe().then(logout);
              }}
              style={{ ...roundButton, width: "100%", minHeight: "3rem", fontSize: "0.95rem" }}
            >
              ログアウト
            </button>
            <button type="button" onClick={() => setSheet(null)} style={quietButton}>
              閉じる
            </button>
          </Sheet>
        )}
      </div>
    </PhotoSourceContext.Provider>
  );
};

const Close: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button type="button" aria-label="閉じる" onClick={onClick} style={{ background: SURFACE_2, border: "none", color: TEXT_MAIN, width: 44, height: 44, borderRadius: 999, flexShrink: 0 }}>
    ✕
  </button>
);

/** 子どもをえらぶ段。4人までは横いっぱいに並べ、多ければ横にすべらせる */
const ChildRow: React.FC<{ list: GrowthChild[]; value: string | null; today: string; ages: boolean; onChange: (id: string | null) => void }> = ({ list, value, today, ages, onChange }) => {
  if (list.length === 1) return null;
  const items = [{ id: null as string | null, name: "全員", color: ACCENT, birthDate: undefined as string | undefined }, ...list];
  return (
    <div role="group" aria-label="だれ" data-side-scroll style={{ display: "flex", gap: 8, marginTop: 8, overflowX: "auto", scrollbarWidth: "none" }}>
      {items.map((c) => {
        const on = value === c.id;
        return (
          <button key={c.id ?? "all"} type="button" aria-pressed={on} onClick={() => onChange(c.id)} style={{ flex: list.length <= 4 ? "1 1 0" : "none", minWidth: list.length <= 4 ? 0 : "4.4rem", minHeight: "2.6rem", padding: "5px 6px", borderRadius: 15, background: `${c.color}${on ? "36" : "10"}`, border: `1px solid ${c.color}${on ? "99" : "2b"}`, color: c.color, fontWeight: 600, fontSize: "0.94rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {c.name}
            {ages && c.birthDate && <span style={{ display: "block", fontSize: "0.74rem", fontWeight: 400, color: TEXT_SUB }}>{formatExactAge(c.birthDate, today)}</span>}
          </button>
        );
      })}
    </div>
  );
};

/** 送っている途中・止まっている・入れられなかった、の1行 */
const Sending: React.FC<{ data: FamilyData; /** 送れなかったものを、入れる画面で直す */ onFix: (j: Job) => void }> = ({ data, onFix }) => {
  const { queue, bad } = data;
  const line: React.CSSProperties = { ...glass, borderRadius: 16, padding: "11px 16px", margin: "0 0 12px", fontSize: "0.86rem", lineHeight: 1.6, color: TEXT_SUB };
  const why = { wifi: "動画は、Wi-Fiにつながった時に送るよ", offline: "電波のいい所で、続きから送るよ", full: "写真の置き場所がいっぱい。空いたら送るから、そのままで大丈夫", login: "ログインし直すと、続きから送るよ", error: "うまく送れなかった。少ししたら、また送るよ" };
  return (
    <>
      {queue.left > 0 && (
        <p role="status" style={line}>
          {queue.why ? `まだ${queue.left}点 送れていない。${why[queue.why]}` : `あと${queue.left}点 送っているよ`}
          {queue.why === "wifi" && (
            <button type="button" onClick={data.sendAll} style={{ ...roundButton, display: "block", marginTop: 8 }}>
              今すぐ送る
            </button>
          )}
        </p>
      )}
      {bad.map((j) => (
        <div key={j.id} style={{ ...line, display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{j.log?.content ? `「${j.log.content.split("\n")[0].slice(0, 30)}」は残せなかった。直して、もう一度残してね` : "入れられなかったものが1点あるよ。読めない形か、大きすぎるみたい"}</span>
          <button type="button" onClick={() => onFix(j)} style={roundButton}>
            直す
          </button>
          <button type="button" onClick={() => { if (window.confirm("これを消す？")) void data.drop(j.id); }} style={roundButton}>
            消す
          </button>
        </div>
      ))}
    </>
  );
};

/** 文の記録を、全部読む */
const LogPage: React.FC<{ log: GrowthLog; kids: GrowthChild[]; /** 自分が書いたものだけ */ onEdit?: () => void; onClose: () => void }> = ({ log, kids, onEdit, onClose }) => {
  const [first, ...rest] = log.content.trim().split("\n");
  return (
    <FullPage label="記録" header={<><Close onClick={onClose} /><span style={{ flex: 1 }} />{onEdit && <button type="button" onClick={onEdit} style={roundButton}>直す</button>}</>}>
      <div style={{ padding: "8px 4px", overflowWrap: "anywhere" }}>
        <KidLine kids={kids} w={log} nendo={logNendo(log)} />
        <p style={{ ...small, margin: "4px 0 22px" }}>
          {[log.date ? `${log.date.slice(0, 4)}年${dayText(log.date)}` : "日付は分からない", writtenBy(log)].filter(Boolean).join("・")}
        </p>
        <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 600, lineHeight: 1.6 }}>{first}</h2>
        {rest.length > 0 && <p style={{ margin: "12px 0 0", lineHeight: 1.9, color: TEXT_SUB, whiteSpace: "pre-wrap" }}>{rest.join("\n").trim()}</p>}
      </div>
    </FullPage>
  );
};

const FilterSheet: React.FC<{ filter: GrowthFilter; works: Work[]; logs: GrowthLog[]; child: GrowthChild | undefined; photosOnly: boolean; onChange: (f: GrowthFilter) => void; onClose: () => void }> = ({ filter, works, logs, child, photosOnly, onChange, onClose }) => {
  const one = { ...NO_FILTER, child: filter.child };
  const seen = photosOnly ? logs.filter((g) => photosOf(g).length > 0) : logs;
  const years = nendosOf(filterLogs(seen, one), filterWorks(works, one));
  const list = filter.nendo === null || years.includes(filter.nendo) ? years : [...years, filter.nendo].sort((a, b) => b - a);
  const label = (n: number): string => (child && gradeOf(child.birthDate, n)) ?? `${n}年度`;
  const row: React.CSSProperties = { display: "flex", flexWrap: "wrap", gap: 9, marginBottom: 20 };
  return (
    <Sheet label="しぼる" onClose={onClose}>
      <h3 style={sectionTitleStyle}>しぼる</h3>
      <p style={{ ...small, margin: "0 0 8px" }}>見たいもの</p>
      <div style={row}>
        <Pick on={filter.tag === null} onClick={() => onChange({ ...filter, tag: null })}>ぜんぶ</Pick>
        {[...WORK_TAGS, ...LOG_TAGS.filter((t) => !photosOnly || hasTag(t.id, works, seen))].map((t) => (
          <Pick key={t.id} on={filter.tag === t.id} onClick={() => onChange({ ...filter, tag: t.id })}>
            {t.label}
          </Pick>
        ))}
      </div>
      <p style={{ ...small, margin: "0 0 8px" }}>いつの</p>
      <div style={row}>
        <Pick on={filter.nendo === null} onClick={() => onChange({ ...filter, nendo: null })}>ぜんぶ</Pick>
        {list.map((n) => (
          <Pick key={n} on={filter.nendo === n} onClick={() => onChange({ ...filter, nendo: n })}>
            {label(n)}
          </Pick>
        ))}
      </div>
      <button type="button" onClick={onClose} style={bigButton}>
        これで見る
      </button>
    </Sheet>
  );
};

export default Home;
