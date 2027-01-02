// src/components/kiroku/RecordPage.tsx — MYME の、子どもの成長に残す画面。画面そのものは growth/RecordForm（sukulog と同じもの）
//
// ここにあるのは MYME だけのこと：日記の写真・ドライブの動画・写真の置き場所（uploadQueue）・書きかけ（recordDraft）。
// 大きい写真は、縮めたり作り直したりせず、選んだその場で1枚ずつ端末に写す。途中で閉じても、書きかけから続けられる。
import React, { useMemo, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { DiaryEntry } from "../../domain/models";
import { pickDriveMovie } from "../../infrastructure/drivePicker";
import { diaryQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { getTodayString } from "../../utils/dateUtils";
import RecordForm, { formBadge, formHint, formTile, type Editing, type ExtraTiles, type RecordTools, type TileRoom } from "../growth/RecordForm";
import type { GrowthChild } from "../growth/growthParts";
import DiaryPhoto from "../hibi/DiaryPhoto";
import { dropIfStaged, stillHere } from "../hibi/uploadQueue";
import DriveMovie from "./DriveMovie";
import { readRecordDraft, writeRecordDraft } from "./recordDraft";
import { diaryPhotosOf, photoProblem, stageDiaryPhoto, stageLinkedMovie, stageShot, type Made } from "./stagedPhotos";
import { useMymePhotos } from "./mymePhotos";

export type { Editing };
const NO_ENTRIES: DiaryEntry[] = [];
/** はじめに出す数（4つずつ2段） */
const TWO_ROWS = 8;

type Props = {
  children: GrowthChild[];
  /** はじめに選んでおく子（しぼりこんでいる子） */
  childId?: string | null;
  /** 直す記録。無ければ新しく残す */
  edit?: Editing;
  /** 開いたらすぐ写真を選ぶ */
  autoPick?: boolean;
  /** 残す。だめなら例外 */
  onSave: (made: Made) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
};

const RecordPage: React.FC<Props> = ({ edit, ...rest }) => {
  const store = useLifeStore();
  const source = useMymePhotos();
  const entries = useLiveOr(diaryQ, NO_ENTRIES);
  const [drive, setDrive] = useState(false);
  const [all, setAll] = useState(false);
  const tools = useMemo(
    (): RecordTools => ({
      source,
      stage: stageShot,
      unstage: dropIfStaged,
      stillHere,
      readDraft: readRecordDraft,
      writeDraft: writeRecordDraft,
      problem: photoProblem,
      failed: "残せなかった。書いたものはこのままだから、電波のいい所でもう一度押してみて",
      sure: (photos) => (photos > 0 ? "この記録を消す？（写真・動画は、ドライブの中には残るよ）" : "この記録を消す？"),
      unseenNote: "ここでは大きく出せない形（HEIC など）。元の写真はそのままドライブに残って、ドライブで開けるよ",
      muteNote: "音が、スマホのブラウザでは鳴らない形の動画がある（ビデオカメラに多い形）。残したあとは、押すとドライブで開いて、音も出るよ",
    }),
    [source],
  );

  const extras = ({ grid, cell, count, day, taken, busy, add }: TileRoom): ExtraTiles => {
    /** その日の日記の写真。もう付けたものは出さない */
    const diary = day ? diaryPhotosOf(entries, day).filter((r) => !taken.has(r)) : [];
    /** 選ぶ画面（Google）で選ぶと、その1本だけ MYME が読めるようになる。リンクがあれば、その動画だけを出す */
    const fromDrive = async (id: string | null): Promise<void> => {
      const done = await add([
        async () => {
          const one = await pickDriveMovie(id);
          return one && { photo: await stageLinkedMovie(one), shot: null };
        },
      ]);
      if (done) setDrive(false);
    };
    const driveTile = (
      <button key="drive" type="button" aria-label="ドライブ" aria-expanded={drive} onClick={() => setDrive((v) => !v)} style={{ ...formTile, ...cell, ...(grid ? null : { width: "4.3rem" }) }}>
        <DriveIcon />
        <span>ドライブ</span>
      </button>
    );
    // 候補が多い日は2段まで。残りは「あと8枚」を押すと、全部出る
    const room = Math.max(0, TWO_ROWS - count - 3);
    const rest = all || count + 2 + diary.length <= Math.max(TWO_ROWS, count + 3) ? 0 : diary.length - room;
    const diaryTiles = diary.slice(0, diary.length - rest).map((r, i) => (
      <span key={r} style={{ ...cell, position: "relative", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 14, overflow: "hidden", ...(grid ? null : { width: "4.3rem" }) }}>
        <DiaryPhoto fileId={r} size={124} onTap={() => void add([async () => ({ photo: await stageDiaryPhoto(store, r, day as string), shot: day, from: r })])} />
        <span aria-hidden="true" style={{ ...formBadge, right: 6, bottom: 6, fontSize: "0.9rem" }}>＋</span>
        <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>日記の写真{i + 1}</span>
      </span>
    ));
    const restTile = (n: number): React.ReactNode => (
      <button key="rest" type="button" aria-label={`この日の日記の写真を、あと${n}枚出す`} onClick={() => setAll(true)} style={{ ...formTile, ...cell }}>
        <span>{count + 3 >= TWO_ROWS ? "日記の写真" : "あと"}</span>
        <span>{n}枚</span>
      </button>
    );
    return {
      // 日記の写真が多いときは、ドライブが端に隠れないように前へ
      tiles: diary.length > 2 ? [driveTile, ...diaryTiles, ...(rest > 0 ? [restTile(rest)] : [])] : [...diaryTiles, driveTile],
      note: diary.length > 0 && count === 0 && <p className="record-row-note" style={formHint}>{day === getTodayString() ? "＋の付いた写真は、今日の日記の写真。押すと付く" : "＋の付いた写真は、その日の日記の写真。押すと付く"}</p>,
      below: drive && <DriveMovie busy={busy} onPick={(id) => void fromDrive(id)} />,
    };
  };

  return <RecordForm {...rest} edit={edit} tools={tools} label={edit ? "子どもの記録を直す" : "子どもの成長に残す"} extras={extras} />;
};

const DriveIcon: React.FC = () => (
  <svg width="24" height="22" viewBox="0 0 24 22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <path d="M8.500 2h7l7 12-3.500 6h-14l-3.500-6zM8.500 2l7 12h7M15.500 2l-10.500 18M1.500 14h14" />
  </svg>
);

export default RecordPage;
