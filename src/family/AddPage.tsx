// src/family/AddPage.tsx — sukulog の、記録を残す・直す画面。画面そのものは growth/RecordForm（MYME と同じもの）
//
// 2026-12-31 本人「書くから、メッセージと写真は同じところから入れれたほうが良いよ。MYMEみたいに書くじゃなくて＋とかでもいいし！」
// 残したものは、文だけでも写真つきでも、いったん端末に控えて（queue.ts）裏で送る。電波が無くても残せる。
// 残すのは一覧にいる人ならだれでも。直す・消すは、家族は自分の分だけ、本人は全部（決めているのは functions/family.js の mayEdit）。
import React, { useEffect, useMemo, useRef, useState } from "react";
import RecordForm, { fromRecord, type Editing, type Made, type RecordDraft, type RecordTools } from "../components/growth/RecordForm";
import { usePhotoSource, type GrowthChild } from "../components/growth/growthParts";
import { kidsOf, kindsOf, kindFields, type Work } from "../domain/growth";
import type { GrowthLog } from "../domain/models";
import { useBackClose } from "../hooks/useBackClose";
import { jobLog, jobWork } from "./data";
import { getKv, setKv, type Job } from "./local";
import { stage, stageProblem, stillStaged, sweepStage, takeStaged, unstage } from "./stage";

/** 書きかけ。閉じても、次に ＋ を押すと続きから（ログアウトで消える） */
const DRAFT = "textDraft";
/** v3.26 の「書く」の書きかけ（文だけ）も、続きから書ける */
export const readDraft = async (): Promise<RecordDraft | null> => {
  const d = await getKv<Partial<RecordDraft>>(DRAFT);
  if (!d || typeof d.id !== "string") return null;
  return { id: d.id, shots: d.shots ?? [], kids: d.kids ?? [], when: d.when ?? null, marks: d.marks ?? null, title: d.title ?? "", body: d.body ?? "", mode: d.mode ?? null, at: d.at ?? 0 };
};

/** 送れなかったものを、もう一度入れる画面に */
export const againOf = (j: Job): RecordDraft => {
  const log = jobLog(j);
  return { ...fromRecord(log ? { log } : { work: jobWork(j) }), of: undefined, at: 0 };
};

/** 残すものを、送る列の形に */
export const jobsOf = async ({ works, logs }: Made): Promise<Job[]> =>
  Promise.all([
    ...works.map(async ({ photos, ...work }): Promise<Job> => ({ id: work.id, createdAt: work.createdAt, work, photos: await takeStaged(photos) })),
    ...logs.map(async ({ photos = [], ...log }): Promise<Job> => ({
      id: log.id,
      createdAt: log.createdAt,
      work: { id: log.id, childId: log.childId, ...(log.childIds ? { childIds: log.childIds } : {}), ...(log.date ? { date: log.date } : { nendo: log.nendo }), ...kindFields(log.tags as string[]), note: log.content, createdAt: log.createdAt },
      log,
      photos: await takeStaged(photos),
    })),
  ]);

/** 直したものを、サーバーに頼む形に */
export const editOf = ({ works, logs }: Made): { path: string; body: unknown } => {
  const r: Work | GrowthLog = works[0] ?? logs[0];
  const same = { childId: r.childId, childIds: kidsOf(r), ...(r.date ? { date: r.date } : { nendo: r.nendo }) };
  return works[0] ? { path: `works/${r.id}`, body: { ...same, marks: kindsOf(works[0]), note: works[0].note ?? "" } } : { path: `logs/${r.id}`, body: { ...same, tags: logs[0].tags, content: logs[0].content } };
};

export type Adding = { draft: RecordDraft | null } | { again: Job } | { edit: Editing };

type Props = {
  children: GrowthChild[];
  childId: string | null;
  now: Adding;
  /** 送る列に入れる */
  onAdd: (jobs: Job[]) => Promise<void>;
  /** 直したものをサーバーに残す。だめなら例外 */
  onEdit: (path: string, body: unknown) => Promise<void>;
  onDelete?: () => Promise<void>;
  /** 消す前に聞く時の、ひとこと */
  deleteNote: string;
  onClose: () => void;
};

const AddPage: React.FC<Props> = ({ children, childId, now, onAdd, onEdit, onDelete, deleteNote, onClose }) => {
  const source = usePhotoSource();
  const draft = "draft" in now ? now.draft : null;
  const fresh = "draft" in now;
  const edit = "edit" in now ? now.edit : undefined;
  const [first] = useState(() => ("again" in now ? againOf(now.again) : undefined));
  /** 書きかけを控えない時（直している時）に、触ったか */
  const touched = useRef(false);
  useEffect(() => {
    if (fresh) void sweepStage((draft?.shots ?? []).flatMap((s) => s.photos.map((p) => p.ref)));
    // 開いたときの1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tools = useMemo(
    (): RecordTools => ({
      source,
      stage,
      unstage,
      stillHere: stillStaged,
      readDraft: () => draft,
      writeDraft: (_key, d) => {
        touched.current = d !== null;
        if (fresh) void setKv(DRAFT, d);
      },
      problem: stageProblem,
      failed: edit ? "残せなかった。書いたものはこのままだから、電波のいい所でもう一度押してみてね" : "スマホの空きが足りないかも。写真や動画を減らして、もう一度やってみてね",
      sure: () => `この記録を消す？${deleteNote}`,
      muteNote: "音が、スマホのブラウザでは鳴らない形の動画がある（ビデオカメラに多い形）。残したあとは、押すとドライブで開くよ",
      maxText: 20_000,
    }),
    [source, draft, fresh, edit, deleteNote],
  );

  const close = (): boolean => {
    if (!fresh && touched.current && !window.confirm("直した所は、まだ残していないよ。やめる？")) return false;
    onClose();
    return true;
  };
  const [guard, setGuard] = useState(0);

  const save = async (made: Made): Promise<void> => {
    if (edit) {
      const { path, body } = editOf(made);
      return onEdit(path, body);
    }
    await onAdd(await jobsOf(made));
    await unstage([...made.works, ...made.logs].flatMap((r) => (r.photos ?? []).map((p) => p.ref)));
  };

  return (
    <>
      <BackGuard key={guard} onBack={() => { if (!close()) setGuard((n) => n + 1); }} />
      <RecordForm tools={tools} label={edit ? "記録を直す" : "成長に残す"} children={children} childId={childId} edit={edit} first={first} fixedPhotos onSave={save} onDelete={onDelete} onClose={() => void close()} />
    </>
  );
};

/** 戻るボタンを1回受け取る。やめなかったときは、key を変えて置き直す */
const BackGuard: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  useBackClose(true, onBack);
  return null;
};

export default AddPage;
