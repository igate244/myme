// src/family/AddPage.tsx — sukulog の、記録を残す・直す画面。画面そのものは growth/RecordForm（MYME と同じもの）
//
// 2026-12-31 本人「書くから、メッセージと写真は同じところから入れれたほうが良いよ。MYMEみたいに書くじゃなくて＋とかでもいいし！」
// 直す時も同じ画面。写真・動画を足したり外したりできる（2027-01-02 本人「直すを押しても写真を追加できなかった」）。写真を足した直しも、同じ列で送る。
// 残したものは、文だけでも写真つきでも、いったん端末に控えて（queue.ts）裏で送る。電波が無くても残せる。
// 残すのは一覧にいる人ならだれでも。直す・消すは、家族は自分の分だけ、本人は全部（決めているのは functions/family.js の mayEdit）。
import React, { useEffect, useMemo, useRef, useState } from "react";
import RecordForm, { fromRecord, type Editing, type Made, type RecordDraft, type RecordTools } from "../components/growth/RecordForm";
import { usePhotoSource, type GrowthChild } from "../components/growth/growthParts";
import { kidsOf, kindsOf, kindFields, type Work, type WorkPhoto } from "../domain/growth";
import type { GrowthLog } from "../domain/models";
import { useBackClose } from "../hooks/useBackClose";
import { newId } from "../utils/id";
import { jobLog, jobWork } from "./data";
import { dropKv, getKv, kvIds, setKv, type Job } from "./local";
import { atHand, stage, stageProblem, stillStaged, sweepStage, takeStaged, unstage } from "./stage";

/** 書きかけ。閉じても、次に ＋ を押すと続きから（ログアウトで消える） */
const DRAFT = "textDraft";
/** 直しかけ。記録ごとに（MYME と同じ） */
const FIXING = "edit:";
const recordOf = (e: Editing): Work | GrowthLog => ("log" in e ? e.log : e.work);
/** 直している間に写真が変わっていたら、直しかけは使わない（外した写真を、また付けないように） */
export const readFixing = async (e: Editing): Promise<RecordDraft | null> => {
  const r = recordOf(e);
  const d = await getKv<RecordDraft>(FIXING + r.id);
  const here = new Set((r.photos ?? []).map((p) => p.ref));
  return d && Array.isArray(d.shots) && d.shots.every((s) => s.photos.every((p) => atHand(p.ref) || here.has(p.ref))) ? d : null;
};
/** 書きかけ・直しかけで使っている、仮置きの写真 */
const inUse = async (): Promise<string[]> => {
  const drafts = await Promise.all([DRAFT, ...(await kvIds(FIXING))].map((id) => getKv<Partial<RecordDraft>>(id)));
  return drafts.flatMap((d) => (d?.shots ?? []).flatMap((s) => s.photos.map((p) => p.ref)));
};
/** v3.26 の「書く」の書きかけ（文だけ）も、続きから書ける */
export const readDraft = async (): Promise<RecordDraft | null> => {
  const d = await getKv<Partial<RecordDraft>>(DRAFT);
  if (!d || typeof d.id !== "string") return null;
  return { id: d.id, shots: d.shots ?? [], kids: d.kids ?? [], when: d.when ?? null, marks: d.marks ?? null, title: d.title ?? "", body: d.body ?? "", mode: d.mode ?? null, at: d.at ?? 0 };
};

/** 送れなかったものを、もう一度入れる画面に */
export const againOf = (j: Job): RecordDraft => {
  const log = jobLog(j);
  const d = { ...fromRecord(log ? { log } : { work: jobWork(j) }), of: undefined, at: 0 };
  // 直している間に、元の記録が消えていた。手元にある写真と文で、新しい記録として残せるように
  return j.edit ? { ...d, id: newId(), shots: d.shots.filter((s) => s.photos.every((p) => atHand(p.ref))) } : d;
};
/** 送れなかった直しの続き */
export const fixingOf = (j: Job, e: Editing): RecordDraft => ({ ...fromRecord(jobLog(j) ? { log: jobLog(j) as GrowthLog } : { work: jobWork(j) }), of: fromRecord(e).of, at: 0 });

/** 残すものを、送る列の形に。写真は、この端末にあるものだけを送る */
export const jobsOf = async ({ works, logs }: Made): Promise<Job[]> =>
  Promise.all([
    ...works.map(async ({ photos, ...work }): Promise<Job> => ({ id: work.id, createdAt: work.createdAt, work, photos: await takeStaged(photos.filter((p) => atHand(p.ref))) })),
    ...logs.map(async ({ photos = [], ...log }): Promise<Job> => ({
      id: log.id,
      createdAt: log.createdAt,
      work: { id: log.id, childId: log.childId, ...(log.childIds ? { childIds: log.childIds } : {}), ...(log.date ? { date: log.date } : { nendo: log.nendo }), ...kindFields(log.tags as string[]), note: log.content, createdAt: log.createdAt },
      log,
      photos: await takeStaged(photos.filter((p) => atHand(p.ref))),
    })),
  ]);

/** 外した写真の印 */
const droppedOf = (before: WorkPhoto[], after: WorkPhoto[]): string[] =>
  before
    .filter((p) => !after.some((x) => x.ref === p.ref))
    .map((p) => p.ref.split("~")[1] ?? "");

/** 直したものを、サーバーに頼む形に */
export const editOf = ({ works, logs }: Made): { path: string; body: unknown } => {
  const r: Work | GrowthLog = works[0] ?? logs[0];
  const same = { childId: r.childId, childIds: kidsOf(r), ...(r.date ? { date: r.date } : { nendo: r.nendo }) };
  return works[0] ? { path: `works/${r.id}`, body: { ...same, marks: kindsOf(works[0]), note: works[0].note ?? "" } } : { path: `logs/${r.id}`, body: { ...same, tags: logs[0].tags, content: logs[0].content } };
};

export type Adding = { draft: RecordDraft | null } | { again: Job } | { edit: Editing; /** 直しかけ */ kept: RecordDraft | null; /** 送れなかった直し */ from?: Job };

type Props = {
  children: GrowthChild[];
  childId: string | null;
  now: Adding;
  /** 送る列に入れる */
  onAdd: (jobs: Job[]) => Promise<void>;
  /** 直したものをサーバーに残す。だめなら例外 */
  onEdit: (path: string, body: unknown) => Promise<void>;
  /** 写真を足した直し。送る列に入れる */
  onFix: (job: Job) => Promise<void>;
  onDelete?: () => Promise<void>;
  /** 消す前に聞く時の、ひとこと */
  deleteNote: string;
  onClose: () => void;
};

const AddPage: React.FC<Props> = ({ children, childId, now, onAdd, onEdit, onFix, onDelete, deleteNote, onClose }) => {
  const source = usePhotoSource();
  const draft = "draft" in now ? now.draft : "edit" in now ? now.kept : null;
  const fresh = "draft" in now;
  const draftId = fresh ? DRAFT : "edit" in now ? FIXING + recordOf(now.edit).id : null;
  const edit = "edit" in now ? now.edit : undefined;
  const [first] = useState(() => ("again" in now ? againOf(now.again) : undefined));
  /** 書きかけを控えない時（送れなかったものを入れ直している時）に、触ったか */
  const touched = useRef(false);
  useEffect(() => {
    if (fresh) void sweepStage(inUse);
    // 開いたときの1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tools = useMemo(
    (): RecordTools => ({
      source,
      stage,
      unstage,
      stillHere: stillStaged,
      readDraft: (_key, of) => (draft && (!edit || draft.of === of) ? draft : null),
      writeDraft: (_key, d) => {
        touched.current = d !== null;
        if (draftId) void (d ? setKv(draftId, d) : dropKv([draftId]));
      },
      problem: stageProblem,
      failed: edit ? "残せなかった。書いたものはこのままだから、電波のいい所でもう一度押してみてね" : "スマホの空きが足りないかも。写真や動画を減らして、もう一度やってみてね",
      sure: () => `この記録を消す？${deleteNote}`,
      muteNote: "音が、スマホのブラウザでは鳴らない形の動画がある（ビデオカメラに多い形）。残したあとは、押すとドライブで開くよ",
      keepOne: true,
      maxText: 20_000,
    }),
    [source, draft, draftId, edit, deleteNote],
  );

  const close = (): boolean => {
    if (!draftId && touched.current && !window.confirm("直した所は、まだ残していないよ。やめる？")) return false;
    onClose();
    return true;
  };
  const [guard, setGuard] = useState(0);

  const save = async (made: Made): Promise<void> => {
    if (edit) {
      const photos = (made.works[0] ?? made.logs[0]).photos ?? [];
      const drop = droppedOf(recordOf(edit).photos ?? [], photos);
      if (drop.includes("")) throw new Error("どの写真か分からない（一覧が古い）");
      const added = photos.filter((p) => atHand(p.ref)).map((p) => p.ref);
      if (added.length === 0) {
        const { path, body } = editOf(made);
        return onEdit(path, { ...(body as object), drop });
      }
      const [job] = await jobsOf(made);
      await onFix({ ...job, id: newId(), createdAt: Date.now(), edit: { id: job.id, drop, kept: photos.filter((p) => !atHand(p.ref)) } });
      return unstage(added);
    }
    await onAdd(await jobsOf(made));
    await unstage([...made.works, ...made.logs].flatMap((r) => (r.photos ?? []).map((p) => p.ref)));
  };

  return (
    <>
      <BackGuard key={guard} onBack={() => { if (!close()) setGuard((n) => n + 1); }} />
      <RecordForm tools={tools} label={edit ? "記録を直す" : "成長に残す"} children={children} childId={childId} edit={edit} first={first} onSave={save} onDelete={onDelete} onClose={() => void close()} />
    </>
  );
};

/** 戻るボタンを1回受け取る。やめなかったときは、key を変えて置き直す */
const BackGuard: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  useBackClose(true, onBack);
  return null;
};

export default AddPage;
