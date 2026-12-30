// src/components/kiroku/GrowthSection.tsx — 年表のタブの「子どもの成長」（2026-12-29）
//
// 子どもの記録（文）と、絵・工作・作文の写真を1本のタイムラインに。写真だけのページもある。
// 見せ方の部品は components/growth（家族用のアプリでも使う）。ここは MYME の記録・ドライブとつなぐ所。
import React, { useMemo, useRef, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { GrowthLog } from "../../domain/models";
import type { WorkWord } from "../../domain/growthShare";
import { NO_FILTER, WORK_KINDS, buildGrowth, filterLogs, filterWorks, gradeOf, isMovie, logWork, nendosOf, photoGroups, photosOf, type GrowthFilter, type Work } from "../../domain/growth";
import { useBackClose } from "../../hooks/useBackClose";
import { useTarget } from "../../hooks/useTarget";
import { takeNewIntent } from "../../navigation";
import { growthLogsQ, growthShareQ, workWordsQ, worksQ } from "../../store/queries";
import { useLive, useLiveOr } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { getTodayString } from "../../utils/dateUtils";
import { newId } from "../../utils/id";
import LoadError from "../LoadError";
import PersonRow, { ALL } from "../PersonRow";
import PillSwitch from "../PillSwitch";
import WriteButton, { type WriteChoice } from "../WriteButton";
import DayWorks from "../growth/DayWorks";
import GrowthFeed, { NendoHead, gradesText } from "../growth/GrowthFeed";
import PhotoWall from "../growth/PhotoWall";
import WorkAdd from "../growth/WorkAdd";
import WorkEditor from "../growth/WorkEditor";
import WorkPage from "../growth/WorkPage";
import { movieType } from "../growth/readPhoto";
import { WordInput, WordList } from "../growth/Words";
import { PhotoSourceContext, type WorksEntry } from "../growth/growthParts";
import PhotoPager from "../hibi/PhotoPager";
import { UploadWaiting } from "../hibi/UploadBar";
import { dropStaged, keepStaged, stageWork, uploadNow } from "../hibi/uploadQueue";
import EntryEditor, { type EntryDraft, type EntrySave } from "./EntryEditor";
import { GROWTH_TAGS } from "./common";
import { dropLog, saveLogWithPhotos } from "./stagedPhotos";
import { useMymePhotos } from "./mymePhotos";
import type { FamilyPerson } from "./useFamily";
import { LINE_2, TEXT_MUTED, TEXT_SUB, chipStyle, contentMaxWidth, emptyStateStyle, errorTextStyle, fixedHeaderStyle, glass, scrollAreaStyle, secondaryButtonStyle, soft } from "../uiStyles";

const NO_LOGS: GrowthLog[] = [];
const NO_WORKS: Work[] = [];
const NO_WORDS: WorkWord[] = [];
/** しぼりこみの並び（絵で決めた順） */
const TAGS = [...WORK_KINDS, ...["dialogue", "skill", "event", "daily", "other"].map((id) => ({ id, label: GROWTH_TAGS.find((t) => t.id === id)!.label }))];

/** この画面の「＋」は子どものことだけ（2026-12-29 本人「ちゃんと子供の記録に関することだけにして」）。写真か文かで分ける */
const CHOICES: WriteChoice[] = [
  { intent: "work", label: "写真を入れる", desc: "絵・工作・作文。動画も", view: "timeline" },
  { intent: "growth", label: "文で書く", desc: "言葉・できたこと・行事。写真・動画も付く", view: "timeline" },
];

type Props = { people: FamilyPerson[]; head: React.ReactNode; onMembers: () => void };

const GrowthSection: React.FC<Props> = ({ people, head, onMembers }) => {
  const store = useLifeStore();
  const growth = useLive(growthLogsQ);
  const made = useLive(worksQ);
  const logs = growth.data ?? NO_LOGS;
  const works = made.data ?? NO_WORKS;
  const words = useLiveOr(workWordsQ, NO_WORDS);
  const share = useLive(growthShareQ).data;
  const photos = useMymePhotos();
  const { saving, error, run } = useSaving();
  const children = useMemo(() => people.filter((p) => p.role === "child"), [people]);

  const [view, setView] = useState<"line" | "photos">("line");
  const [filter, setFilter] = useState<GrowthFilter>(NO_FILTER);
  const [adding, setAdding] = useState<{ pick: boolean } | null>(() => (takeNewIntent("work") ? { pick: true } : null));
  const [draft, setDraft] = useState<Extract<EntryDraft, { kind: "growth" }> | null>(() => (takeNewIntent("growth") ? { kind: "growth", item: null } : null));
  /** まとまり（同じ日）を開いているとき、その印。中身はいつも今の記録から出す */
  const [bundle, setBundle] = useState<string | null>(null);
  const [workId, setWorkId] = useState<string | null>(null);
  /** タイムラインで動画を押して開いた */
  const [play, setPlay] = useState(false);
  const [zoom, setZoom] = useState<{ refs: string[]; start: number } | null>(null);
  const [editing, setEditing] = useState<string[] | null>(null);

  /** 写真の付いた文の記録。写真のページにも出て、作品と同じ画面で大きく見る */
  const shotLogs = useMemo(() => logs.filter((g) => photosOf(g).length > 0), [logs]);
  const wall = useMemo(() => photoGroups(works, shotLogs, filter), [works, shotLogs, filter]);
  const groups = useMemo(() => buildGrowth(logs, works, children, filter), [logs, works, children, filter]);
  const entry = useMemo(() => groups.flatMap((g) => g.entries).find((e): e is WorksEntry => e.key === bundle && e.type === "works") ?? null, [groups, bundle]);
  const inOrder = useMemo(() => wall.flatMap((g) => g.works), [wall]);
  // 検索から来た作品が、今のしぼりこみに入っていないこともある
  const around = workId === null ? NO_WORKS : inOrder.some((w) => w.id === workId) ? inOrder : [...works, ...shotLogs.map(logWork)].filter((w) => w.id === workId);
  const edited = useMemo(() => works.filter((w) => editing?.includes(w.id)), [works, editing]);

  useBackClose(draft !== null, () => setDraft(null));
  useBackClose(entry !== null, () => setBundle(null));
  useBackClose(around.length > 0, () => setWorkId(null));
  useBackClose(zoom !== null, () => setZoom(null));
  useBackClose(edited.length > 0, () => setEditing(null));

  useTarget(["growth", "work"], !growth.loading && !made.loading, (t) => {
    if (t.type === "work") setWorkId(works.some((w) => w.id === t.id) ? t.id : null);
    else {
      const item = logs.find((g) => g.id === t.id);
      if (item) openLog(item);
    }
  });

  const openWork = (w: Work): void => {
    setPlay(isMovie(w.photos[0]));
    setWorkId(w.id);
  };
  /** 写真のある記録は大きく見る画面で、文だけなら直す画面で開く */
  const openLog = (g: GrowthLog): void => (photosOf(g).length > 0 ? openWork(logWork(g)) : setDraft({ kind: "growth", item: g }));

  /** 選べる年度。選んでいる年度は、子を変えて記録が無くなっても残す（外せるように） */
  const nendos = useMemo(() => {
    const one = { ...NO_FILTER, child: filter.child };
    const list = nendosOf(filterLogs(view === "photos" ? shotLogs : logs, one), filterWorks(works, one));
    return filter.nendo === null || list.includes(filter.nendo) ? list : [...list, filter.nendo].sort((a, b) => b - a);
  }, [logs, shotLogs, works, view, filter.child, filter.nendo]);
  const child = children.find((c) => c.id === filter.child);
  /** 写真のページで使えるしぼりこみ：作品の種類と、写真の付いた記録にある印 */
  const onPhotos = (id: string): boolean => WORK_KINDS.some((k) => k.id === id) || shotLogs.some((g) => (g.tags as string[]).includes(id));
  const shownChildren = child ? [child] : children;
  const tags = TAGS.filter((t) => (view === "photos" ? onPhotos(t.id) : t.id !== "other" || logs.some((g) => (g.tags as string[]).includes("other"))));
  // 選んだものは先頭に（横に送らなくても、何でしぼっているか見える）
  const chips = [...tags.filter((t) => t.id === filter.tag), ...tags.filter((t) => t.id !== filter.tag)];

  const switchView = (v: "line" | "photos"): void => {
    setView(v);
    if (v === "photos" && filter.tag && !onPhotos(filter.tag)) setFilter((f) => ({ ...f, tag: null }));
    window.scrollTo(0, 0);
  };

  const saveLog = async (value: EntrySave): Promise<void> => {
    if (value.kind !== "growth") return;
    const old = value.id ? logs.find((g) => g.id === value.id) : undefined;
    const ok = await run(() =>
      saveLogWithPhotos(store, { ...(old ?? {}), id: value.id ?? newId(), childId: value.childId, date: value.date, content: value.content, tags: value.tags, photos: value.photos, createdAt: value.createdAt ?? old?.createdAt ?? Date.now() }, !old),
    );
    if (ok) setDraft(null);
  };
  const removeLog = async (id: string): Promise<void> => {
    if (await run(() => dropLog(store, id), "削除に失敗しました")) setDraft(null);
  };

  /** 写真は選んだ時に端末へ写してある。名前を付けて記録を足せば、ドライブには裏で上がる */
  const addWorks = async (list: Work[]): Promise<void> => {
    // 1時間たつとドライブとの連携が切れている。押したこの流れの中でつなぎ直す（あとからだと、開き直すまで待ちのままになる）
    const upload = uploadNow(store);
    const stamp = Date.now();
    const names = new Map<string, string>();
    list.forEach((w, i) => w.photos.forEach((p, k) => names.set(p.ref, `${w.date ?? `${w.nendo}年度`}_${stamp}_${i + 1}${w.photos.length > 1 ? `-${k + 1}` : ""}${exts.current.get(p.ref) ?? ".jpg"}`)));
    await store.addWorks(list);
    await keepStaged(names);
    void upload();
    setAdding(null);
  };
  /** 元のファイルの種類（.jpg・.png・.heic など）は、ドライブに置く名前でもそのまま */
  const exts = useRef(new Map<string, string>());
  const stage = async (original: File, small: Blob | null): Promise<string> => {
    const ref = await stageWork(original, small, original.name, movieType(original) ? { kind: "video" } : {});
    exts.current.set(ref, (/\.[A-Za-z0-9]{2,5}$/.exec(original.name)?.[0] ?? (original.type.startsWith("video/") ? ".mp4" : original.type === "image/png" ? ".png" : ".jpg")).toLowerCase());
    return ref;
  };

  const saveWorks = async (change: (w: Work) => Work): Promise<void> => {
    const ids = edited.map((w) => w.id);
    if (await run(() => Promise.all(ids.map((id) => store.editWork(id, change))))) {
      setEditing(null);
      // 日付やだれのかを変えると、開いていたまとまりは無くなることがある
      if (ids.length > 1) setBundle(null);
    }
  };
  const removeWork = async (id: string): Promise<void> => {
    if (await run(() => store.deleteWork(id), "削除に失敗しました")) {
      setEditing(null);
      setWorkId(null);
    }
  };

  const addWord = (w: Work, text: string): Promise<boolean> => run(() => store.addWorkWord({ id: newId(), workId: w.id, text, createdAt: Date.now(), byName: share?.me || "自分" /* 家族のアプリでは、今の呼び名で出る */ }));

  const zoomTo = (w: Work, start: number): void => {
    const p = w.photos[start];
    // ブラウザで開けない形（HEIC など）は、ドライブの画面で
    if (p.type) {
      const url = photos.driveUrl(p.ref);
      if (url) window.open(url, "_blank", "noopener");
      return;
    }
    const seen = w.photos.filter((x) => !x.type);
    setZoom({ refs: seen.map((x) => x.ref), start: seen.indexOf(p) });
  };

  const loading = growth.loading || made.loading;
  const failed = growth.error || made.error;
  const nothing = view === "photos" ? wall.length === 0 : groups.length === 0;
  const filtered = filter.child !== null || filter.tag !== null || filter.nendo !== null;

  return (
    <PhotoSourceContext.Provider value={photos}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 11 }}>
          {head}
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <PersonRow people={children} value={filter.child ?? ALL} onChange={(id) => setFilter((f) => ({ ...f, child: id === ALL ? null : id }))} />
            </div>
            <div style={{ flexShrink: 0 }}>
              <PillSwitch label="見せ方" items={[{ id: "line", label: "タイムライン" }, { id: "photos", label: "写真" }]} value={view} onChange={switchView} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center", overflowX: "auto", margin: "-2px -16px 0", padding: "0 16px 2px", scrollbarWidth: "none" }}>
            {chips.map((t) => (
              <button key={t.id} type="button" aria-pressed={filter.tag === t.id} onClick={() => setFilter((f) => ({ ...f, tag: f.tag === t.id ? null : t.id }))} style={{ ...chipStyle(filter.tag === t.id), flexShrink: 0 }}>
                {t.label}
              </button>
            ))}
            {(nendos.length > 1 || filter.nendo !== null) && <span aria-hidden="true" style={{ width: 1, height: 16, background: LINE_2, flexShrink: 0, margin: "0 3px" }} />}
            {(nendos.length > 1 || filter.nendo !== null) &&
              nendos.map((n) => (
                <button key={n} type="button" aria-pressed={filter.nendo === n} onClick={() => setFilter((f) => ({ ...f, nendo: f.nendo === n ? null : n }))} style={{ ...chipStyle(filter.nendo === n), flexShrink: 0 }}>
                  {(child && gradeOf(child.birthDate, n)) ?? `${n}年度`}
                </button>
              ))}
          </div>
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
                  <button type="button" onClick={() => setAdding({ pick: true })} style={{ ...secondaryButtonStyle, border: "none", ...soft, borderRadius: 999, padding: "10px 18px", whiteSpace: "nowrap" }}>
                    写真をえらぶ
                  </button>
                </div>
              )}
              {nothing ? (
                (filtered || view === "photos") && <p style={emptyStateStyle}>{filtered ? "このしぼりこみに合うものは、まだない" : "写真のある記録は、まだない"}</p>
              ) : view === "line" ? (
                <GrowthFeed
                  groups={groups}
                  shown={shownChildren}
                  children={children}
                  today={getTodayString()}
                  onLog={openLog}
                  onWorks={(e) => (e.works.length === 1 ? openWork(e.works[0]) : setBundle(e.key))}
                  onBirth={onMembers}
                />
              ) : (
                wall.map((g, i) => (
                  <section key={g.nendo ?? "none"}>
                    <NendoHead nendo={g.nendo} grades={gradesText(shownChildren, g.nendo)} count={`${g.works.length}点`} first={i === 0} />
                    <PhotoWall works={g.works} children={children} dots={filter.child === null && children.length > 1} onOpen={openWork} />
                  </section>
                ))
              )}
            </>
          )}
        </div>
      </div>

      <WriteButton
        only={CHOICES}
        title={child ? `${child.name}の何を残す？` : "子どもの何を残す？"}
        onPick={(c) => {
          if (children.length === 0) onMembers();
          else if (c.intent === "work") setAdding({ pick: true });
          else setDraft({ kind: "growth", item: null, childId: filter.child ?? undefined });
        }}
      />

      {entry && <DayWorks entry={entry} children={children} onOpen={openWork} onEditAll={() => setEditing(entry.works.map((w) => w.id))} onClose={() => setBundle(null)} />}
      {around.length > 0 && workId && (
        <WorkPage works={around} id={workId} play={play} children={children} onMove={setWorkId} onZoom={zoomTo} onEdit={(w) => (w.log ? setDraft({ kind: "growth", item: w.log }) : setEditing([w.id]))}
          onClose={() => setWorkId(null)}
          extra={(w) => (
            <>
              {/* 自分の作品と記録なので、家族が書いたひとことも消せる */}
              <WordList words={words.filter((x) => x.workId === w.id).map((x) => ({ id: x.id, name: x.byName, text: x.text, createdAt: x.createdAt, mine: true }))} onDelete={(x) => void run(() => store.deleteWorkWord(x.id), "消せなかった")} />
              {error && <p style={errorTextStyle}>{error}</p>}
            </>
          )}
          footer={(w) => <WordInput key={w.id} onAdd={(text) => addWord(w, text)} />}
        />
      )}
      {zoom && <PhotoPager refs={zoom.refs} start={zoom.start} thumb={photos.thumb} full={photos.full} onClose={() => setZoom(null)} />}
      {edited.length > 0 && (
        <WorkEditor
          key={edited.map((w) => w.id).join()}
          works={edited}
          children={children}
          saving={saving}
          error={error}
          onSave={(change) => void saveWorks(change)}
          onDelete={() => void removeWork(edited[0].id)}
          onClose={() => setEditing(null)}
        />
      )}
      {adding && children.length > 0 && <WorkAdd children={children} childId={filter.child} autoPick={adding.pick} stage={stage} unstage={(refs) => void dropStaged(refs).catch((e: unknown) => console.error(e))} onSave={addWorks} onClose={() => setAdding(null)} />}
      {draft && (
        <EntryEditor
          draft={draft}
          people={people}
          children={children}
          saving={saving}
          onSave={(v) => void saveLog(v)}
          onDelete={
            draft.item
              ? () => {
                  const id = draft.item?.id;
                  if (id) void removeLog(id);
                }
              : undefined
          }
          onClose={() => setDraft(null)}
        />
      )}
    </PhotoSourceContext.Provider>
  );
};

export default GrowthSection;
