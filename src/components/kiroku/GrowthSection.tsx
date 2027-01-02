// src/components/kiroku/GrowthSection.tsx — 年表のタブの「子どもの成長」（2026-12-29）
//
// 子どもの記録（文）と、絵・工作・作文の写真を1本のタイムラインに。写真だけのページもある。
// 見せ方の部品は components/growth（家族用のアプリでも使う）。ここは MYME の記録・ドライブとつなぐ所。
import React, { useMemo, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { GrowthLog } from "../../domain/models";
import { sharedWith, type WorkWord } from "../../domain/growthShare";
import { MARKS, NO_FILTER, buildGrowth, isMovie, kindsOf, logNendo, logWork, opensInDrive, photoGroups, photosOf, workNendo, type GrowthFilter, type Work } from "../../domain/growth";
import { firstGrade, lookBack, lookBackLabel, sameGrades, tagGrades } from "../../domain/lookBack";
import { splitPhoto } from "../../domain/photos";
import { useBackClose } from "../../hooks/useBackClose";
import { useTarget } from "../../hooks/useTarget";
import { takeNewIntent } from "../../navigation";
import { growthLogsQ, growthShareQ, videoLooksQ, workWordsQ, worksQ } from "../../store/queries";
import { useLive, useLiveOr } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { getTodayString } from "../../utils/dateUtils";
import { newId } from "../../utils/id";
import LoadError from "../LoadError";
import PersonRow, { ALL } from "../PersonRow";
import Fab from "../Fab";
import DayWorks from "../growth/DayWorks";
import Compare from "../growth/Compare";
import GrowthFeed, { gradesText } from "../growth/GrowthFeed";
import LookBackCard, { LookBackNext } from "../growth/LookBackCard";
import NendoSection, { FilterRow, onPhotos, useFold } from "../growth/Nendo";
import PhotoWall from "../growth/PhotoWall";
import ViewSwitch, { type GrowthView } from "../growth/ViewSwitch";
import WorkEditor from "../growth/WorkEditor";
import WorkPage from "../growth/WorkPage";
import { WordInput, WordList } from "../growth/Words";
import { PhotoSourceContext, type WorksEntry } from "../growth/growthParts";
import PhotoPager from "../hibi/PhotoPager";
import type { Handoff } from "../hibi/photoHandoff";
import { isPending } from "../hibi/uploadQueue";
import { UploadWaiting } from "../hibi/UploadBar";
import PastGrowthPage, { PastGrowthDoor } from "./PastGrowthPage";
import RecordPage, { type Editing } from "./RecordPage";
import { addRecords, dropLog, dropWork, saveLogWithPhotos, saveWork } from "./stagedPhotos";
import { useMymePhotos } from "./mymePhotos";
import type { FamilyPerson } from "./useFamily";
import { TEXT_MUTED, TEXT_SUB, contentMaxWidth, emptyStateStyle, errorTextStyle, fixedHeaderStyle, glass, scrollAreaStyle, secondaryButtonStyle, soft } from "../uiStyles";

const NO_LOGS: GrowthLog[] = [];
const NO_WORKS: Work[] = [];
const NO_WORDS: WorkWord[] = [];
/** 印の並び（絵で決めた順）。その他は、付いた記録があるときだけ */
const TAGS = [...MARKS, { id: "other", label: "その他" }];

type Props = { people: FamilyPerson[]; head: React.ReactNode; onMembers: () => void };

const GrowthSection: React.FC<Props> = ({ people, head, onMembers }) => {
  const store = useLifeStore();
  const growth = useLive(growthLogsQ);
  const made = useLive(worksQ);
  const logs = growth.data ?? NO_LOGS;
  const works = made.data ?? NO_WORKS;
  const words = useLiveOr(workWordsQ, NO_WORDS);
  const share = useLive(growthShareQ).data;
  const sharing = share !== undefined && sharedWith(share).length > 0;
  const looks = useLive(videoLooksQ).data;
  const photos = useMymePhotos();
  const { saving, error, run } = useSaving();
  const children = useMemo(() => people.filter((p) => p.role === "child"), [people]);

  const [shownView, setView] = useState<GrowthView>("line");
  /** くらべる学年。選ぶまでは、おすすめの学年 */
  const [grade, setGrade] = useState<string | null>(null);
  const [filter, setFilter] = useState<GrowthFilter>(NO_FILTER);
  /** 残す画面。edit があれば、その記録を直す */
  const fold = useFold();
  const [page, setPage] = useState<{ pick?: boolean; edit?: Editing } | null>(() => (takeNewIntent("work") ? { pick: true } : takeNewIntent("growth") ? {} : null));
  /** まとまり（同じ日）を開いているとき、その印。中身はいつも今の記録から出す */
  const [bundle, setBundle] = useState<string | null>(null);
  const [workId, setWorkId] = useState<string | null>(null);
  /** 大きく見る画面で、前後にめくる並び。無ければ写真のページの順 */
  const [stream, setStream] = useState<string[] | null>(null);
  /** タイムラインで動画を押して開いた */
  const [play, setPlay] = useState(false);
  const [zoom, setZoom] = useState<{ refs: string[]; start: number; from?: Handoff } | null>(null);
  const [editing, setEditing] = useState<string[] | null>(null);
  /** 昔の日記から拾ったものを見る画面（1回きり。終わりにしたら入口も出ない） */
  const [past, setPast] = useState(false);

  /** 写真の付いた文の記録。写真のページにも出て、作品と同じ画面で大きく見る */
  const shotLogs = useMemo(() => logs.filter((g) => photosOf(g).length > 0), [logs]);
  const wall = useMemo(() => photoGroups(works, shotLogs, filter), [works, shotLogs, filter]);
  const groups = useMemo(() => buildGrowth(logs, works, children, filter), [logs, works, children, filter]);
  const today = getTodayString();
  const back = useMemo(() => lookBack(logs, works, today, filter.child), [logs, works, today, filter.child]);
  const grades = useMemo(() => sameGrades(children, logs, works, today), [children, logs, works, today]);
  const view = shownView === "compare" && grades.length === 0 ? "line" : shownView;
  const atGrade = grades.some((r) => r.label === grade) ? grade : firstGrade(grades, today, children);
  const entry = useMemo(() => groups.flatMap((g) => g.entries).find((e): e is WorksEntry => e.key === bundle && e.type === "works") ?? null, [groups, bundle]);
  const inOrder = useMemo(() => wall.flatMap((g) => g.works), [wall]);
  // 検索から来た作品が、今のしぼりこみに入っていないこともある
  const flow = useMemo(() => {
    if (!stream) return NO_WORKS;
    const all = new Map([...works, ...logs.map(logWork)].map((w) => [w.id, w]));
    return stream.flatMap((id) => all.get(id) ?? []);
  }, [stream, works, logs]);
  const around = workId === null ? NO_WORKS : flow.some((w) => w.id === workId) ? flow : inOrder.some((w) => w.id === workId) ? inOrder : [...works, ...shotLogs.map(logWork)].filter((w) => w.id === workId);
  /** 「○年前のきょう」から開いている */
  const fromBack = stream !== null && around === flow && back.length > 0 && back.every((b, i) => b.work.id === stream[i]);
  const edited = useMemo(() => works.filter((w) => editing?.includes(w.id)), [works, editing]);

  useBackClose(page !== null && children.length + (page.edit ? 1 : 0) > 0, () => setPage(null));
  useBackClose(entry !== null, () => setBundle(null));
  useBackClose(around.length > 0, () => setWorkId(null));
  useBackClose(zoom !== null, () => setZoom(null));
  useBackClose(edited.length > 0, () => setEditing(null));

  useTarget(["growth", "work"], !growth.loading && !made.loading, (t) => {
    if (t.type === "work") {
      setStream(null);
      setWorkId(works.some((w) => w.id === t.id) ? t.id : null);
    }
    else {
      const item = logs.find((g) => g.id === t.id);
      if (item) openLog(item, false);
    }
  });

  /** tap：指で押した時。ドライブで開く動画は、そのままドライブも開く（戻ってくると記録が出ている） */
  const openWork = (w: Work, tap = true, list?: Work[]): void => {
    const url = tap && opensInDrive(w.photos[0]) ? photos.driveUrl(w.photos[0].ref) : null;
    if (url) window.open(url, "_blank", "noopener");
    setPlay(isMovie(w.photos[0]));
    setStream(list ? list.map((x) => x.id) : null);
    setWorkId(w.id);
  };
  /** 写真のある記録は大きく見る画面で、文だけなら直す画面で開く */
  const openLog = (g: GrowthLog, tap = true): void => (photosOf(g).length > 0 ? openWork(logWork(g), tap) : setPage({ edit: { log: g } }));

  const child = children.find((c) => c.id === filter.child);
  const shownChildren = child ? [child] : children;
  const switchView = (v: GrowthView): void => {
    setView(v);
    if (v === "photos" && filter.tag && !onPhotos(filter.tag, works, logs)) setFilter((f) => ({ ...f, tag: null }));
  };

  const saveWorks = async (change: (w: Work) => Work): Promise<void> => {
    const ids = edited.map((w) => w.id);
    if (await run(() => Promise.all(ids.map((id) => store.editWork(id, change))))) {
      setEditing(null);
      // 日付やだれのかを変えると、開いていたまとまりは無くなることがある
      if (ids.length > 1) setBundle(null);
    }
  };
  const addWord = (w: Work, text: string): Promise<boolean> => run(() => store.addWorkWord({ id: newId(), workId: w.id, text, createdAt: Date.now(), byName: share?.me || "自分" /* 家族のアプリでは、今の呼び名で出る */ }));

  const zoomTo = (w: Work, start: number, from?: Handoff): void => {
    const p = w.photos[start];
    // ブラウザで開けない形（HEIC など）は、ドライブの画面で
    if (p.type) {
      const url = photos.driveUrl(p.ref);
      if (url) window.open(url, "_blank", "noopener");
      return;
    }
    const seen = w.photos.filter((x) => !x.type);
    setZoom({ refs: seen.map((x) => x.ref), start: seen.indexOf(p), from });
  };

  const loading = growth.loading || made.loading;
  const failed = growth.error || made.error;
  const nothing = view === "photos" ? wall.length === 0 : groups.length === 0;
  const filtered = filter.child !== null || filter.tag !== null || filter.nendo !== null;

  return (
    <PhotoSourceContext.Provider value={photos}>
      <div data-top-bar style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 11 }}>
          {head}
          {view !== "compare" && <PersonRow people={children} value={filter.child ?? ALL} onChange={(id) => setFilter((f) => ({ ...f, child: id === ALL ? null : id }))} />}
          <FilterRow filter={filter} works={works} logs={logs} child={child} photosOnly={view === "photos"} noYear={view === "compare"} onChange={setFilter} />
        </div>
      </div>

      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 96, minWidth: 0 }}>
          {error && <p style={{ ...errorTextStyle, margin: "0 0 10px" }}>{error}</p>}
          <UploadWaiting />
          {photos.needsLink && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, ...glass, borderRadius: 14, padding: "9px 12px", marginBottom: 12, fontSize: "0.8rem", color: TEXT_SUB }}>
              <span style={{ flex: 1 }}>まだこの端末で見ていない写真がドライブにあるよ</span>
              <button type="button" onClick={photos.link} style={{ ...secondaryButtonStyle, border: "none", ...soft, borderRadius: 999, padding: "6px 14px", fontSize: "0.8rem", flexShrink: 0 }}>
                つなぐ
              </button>
            </div>
          )}
          {failed ? (
            <LoadError message="子どもの成長を読み込めなかった" onRetry={() => { growth.retry(); made.retry(); }} />
          ) : loading ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : children.length === 0 && logs.length === 0 ? (
            <div style={emptyStateStyle}>
              <p style={{ margin: "0 0 14px" }}>はじめに、子どもの名前と誕生日を入れてね。年齢と学年は自動で出るよ。</p>
              <button type="button" onClick={onMembers} style={secondaryButtonStyle}>
                家族を足す
              </button>
            </div>
          ) : (
            <>
              {works.length === 0 && children.length > 0 && (
                <div style={{ ...glass, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12, padding: "14px 16px", marginBottom: 16 }}>
                  <span style={{ flex: "1 1 11rem", fontSize: "0.86rem", lineHeight: 1.7, color: TEXT_SUB }}>絵・工作・作文の写真や動画を、何枚でもまとめて入れられるよ</span>
                  <button type="button" onClick={() => setPage({ pick: true })} style={{ ...secondaryButtonStyle, border: "none", ...soft, borderRadius: 999, padding: "10px 18px", whiteSpace: "nowrap" }}>
                    写真をえらぶ
                  </button>
                </div>
              )}
              {(works.length > 0 || logs.length > 0) && <ViewSwitch value={view} compare={grades.length > 0} onChange={switchView} />}
              {view === "line" && children.length > 0 && <PastGrowthDoor onOpen={() => setPast(true)} />}
              {view === "line" && filter.tag === null && filter.nendo === null && back.length > 0 && <LookBackCard item={back[0]} children={children} onOpen={() => openWork(back[0].work, true, back.map((b) => b.work))} />}
              {view === "compare" ? (
                <Compare rows={tagGrades(grades, filter.tag)} value={atGrade} children={children} onChange={setGrade} onOpen={(w, list) => openWork(w, true, list)} />
              ) : nothing ? (
                (filtered || view === "photos") && <p style={emptyStateStyle}>{filtered ? "このしぼりこみに合うものは、まだない" : "写真のある記録は、まだない"}</p>
              ) : view === "line" ? (
                <GrowthFeed
                  groups={groups}
                  shown={shownChildren}
                  children={children}
                  today={today}
                  onLog={openLog}
                  onWorks={(e) => (e.works.length === 1 ? openWork(e.works[0]) : setBundle(e.key))}
                  onBirth={onMembers}
                  fold={fold}
                />
              ) : (
                wall.map((g, i) => (
                  <NendoSection stick key={g.nendo ?? "none"} nendo={g.nendo} grades={gradesText(shownChildren, g.nendo)} count={`${g.works.length}点`} counted first={i === 0} years={wall.map((x) => x.nendo)} fold={wall.length > 1 ? fold : undefined}>
                    <PhotoWall works={g.works} children={children} dots={filter.child === null && children.length > 1} onOpen={(w) => openWork(w)} />
                  </NendoSection>
                ))
              )}
            </>
          )}
        </div>
      </div>

      <Fab label="子どもの成長に残す" onClick={() => (children.length === 0 ? onMembers() : setPage({}))} />

      {entry && <DayWorks entry={entry} children={children} onOpen={(w) => openWork(w)} onEditAll={() => setEditing(entry.works.map((w) => w.id))} onClose={() => setBundle(null)} />}
      {around.length > 0 && workId && (
        <WorkPage works={around} id={workId} play={play} children={children} title={fromBack ? (w) => lookBackLabel(back.find((b) => b.work.id === w.id) ?? back[0]) : undefined} onMove={setWorkId} onZoom={zoomTo} onEdit={(w) => setPage({ edit: w.log ? { log: w.log } : { work: w } })}
          onClose={() => setWorkId(null)}
          extra={(w) => (
            <>
              {/* 自分の作品と記録なので、家族が書いたひとことも消せる */}
              <WordList words={words.filter((x) => x.workId === w.id).map((x) => ({ id: x.id, name: x.byName, text: x.text, createdAt: x.createdAt, mine: true }))} onDelete={(x) => void run(() => store.deleteWorkWord(x.id), "消せなかった")} />
              {sharing && w.photos.some((p) => opensInDrive(p) && !isPending(p.ref) && looks?.get(splitPhoto(p.ref).full)?.shut) && (
                <p style={{ margin: "14px 0 0", fontSize: "0.78rem", lineHeight: 1.7, color: TEXT_MUTED }}>この動画は持ち主がほかの人だから、家族に見る許可を付けられなかった。持ち主に共有してもらうか、スマホに保存してから「写真・動画」で付けてね</p>
              )}
              {error && <p style={errorTextStyle}>{error}</p>}
              {fromBack && <LookBackNext list={back} id={w.id} onMove={setWorkId} />}
            </>
          )}
          footer={(w) => w.photos.length > 0 && <WordInput key={w.id} onAdd={(text) => addWord(w, text)} />}
        />
      )}
      {zoom && <PhotoPager refs={zoom.refs} start={zoom.start} from={zoom.from} thumb={photos.thumb} full={photos.full} onClose={() => setZoom(null)} />}
      {edited.length > 0 && (
        <WorkEditor
          key={edited.map((w) => w.id).join()}
          works={edited}
          children={children}
          saving={saving}
          error={error}
          onSave={(change) => void saveWorks(change)}
          marks={TAGS.filter((t) => t.id !== "other" || edited.some((w) => kindsOf(w).includes("other")))}
          onClose={() => setEditing(null)}
        />
      )}
      {past && <PastGrowthPage children={children} logs={logs} sharing={sharing} onClose={() => setPast(false)} />}
      {page && (page.edit || children.length > 0) && (
        <RecordPage
          key={page.edit ? ("log" in page.edit ? page.edit.log.id : page.edit.work.id) : "new"}
          children={children}
          childId={filter.child}
          edit={page.edit}
          autoPick={page.pick}
          onSave={async (made) => {
            if (!page.edit) await addRecords(store, made);
            else if ("log" in page.edit) await saveLogWithPhotos(store, made.logs[0], false);
            else await saveWork(store, made.works[0]);
            fold.show([...made.logs.map(logNendo), ...made.works.map(workNendo)]);
            setPage(null);
          }}
          onDelete={
            page.edit &&
            (async () => {
              if (!page.edit) return;
              await ("log" in page.edit ? dropLog(store, page.edit.log.id) : dropWork(store, page.edit.work.id));
              setPage(null);
              setWorkId(null);
            })
          }
          onClose={() => setPage(null)}
        />
      )}
    </PhotoSourceContext.Provider>
  );
};

export default GrowthSection;
