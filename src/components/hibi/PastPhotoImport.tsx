// src/components/hibi/PastPhotoImport.tsx — 10年日記の過去写真を日記につける（2026-12-20 追加）
//
// 10年日記の「写真」書き出し（ファイル名が 2025_12_6-1.jpg ＝ その日の1枚目）を選ぶと、
// 名前の日付の日記に写真をつける。写真は今の写真と同じく「MYME 日記写真」に、大きい写真と一覧用の小さい写真で置く。
//   * MYMEは自分で作ったファイルしか触れない許可なので、ドライブの別フォルダは直接読めない → 端末のファイル選びで選んでもらう
//   * 置いた写真は「10n_元の名前」。同じ名前がもうあれば置かずに使う → 途中でやめても、選び直せば続きから
//   * 12-20 速くした：ドライブから取り込むときは写真をドライブの中だけで写す（copy）。一覧用の小さい写真はクラウド（photoThumbs）にだけ置き、
//     日記には大きい写真の id だけ持つ（小さい写真は「大きい id#t」で探す）。10枚ずつ同時に
//   * 日記が無い日は、写真だけの日記を作る
import React, { useEffect, useRef, useState } from "react";
import { driveService, DriveAuthError, DriveReadAuthError } from "../../infrastructure/GoogleDriveService";
import { joinPhoto, parsePastPhotoName, pastPhotoDriveNames } from "../../domain/photos";
import { shrinkImage } from "../../utils/image";
import type { DiaryEntry } from "../../domain/models";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { isThumbSaved, saveThumb } from "./photoThumbs";
import {
  modalOverlayStyle,
  modalContentStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  progressTrackStyle,
  progressFillStyle,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
  DANGER_COLOR,
} from "../uiStyles";

interface Item {
  name: string;
  date: string;
  order: number;
  load: () => Promise<Blob>;
  /** ドライブの中で「MYME 日記写真」へ写す（ドライブから取り込むときだけ） */
  copy?: (name: string) => Promise<string>;
}

/** ドライブから全部取り込むときのフォルダ名（本人が作った過去写真の置き場） */
const PAST_FOLDER = "過去写真";

type Phase =
  | { kind: "pick" }
  | { kind: "ready"; items: Item[]; skipped: number }
  | { kind: "running"; items: Item[]; done: number; failed: number }
  | { kind: "auth"; items: Item[]; done: number; failed: number; read: boolean }
  | { kind: "listing" }
  | { kind: "done"; photos: number; days: number; failed: number; stopped: boolean }
  | { kind: "error"; message: string };

/** そのまま使っても重くない大きさなら元の写真を大きい写真にする（10年日記の書き出しは1枚100〜300KBほど） */
const KEEP_ORIGINAL_BYTES = 700_000;
const WORKERS = 10;
const SAVE_EVERY = 40;

const PastPhotoImport: React.FC<{
  entries: DiaryEntry[];
  attach: (byDate: Map<string, string[]>) => Promise<number>;
  onFinished: () => void;
  onClose: () => void;
}> = ({ entries, attach, onFinished, onClose }) => {
  const [phase, setPhase] = useState<Phase>({ kind: "pick" });
  const fileRef = useRef<HTMLInputElement>(null);
  const stopRef = useRef(false);
  const store = useLifeStore();
  /** 一時的な読み取りの許可（ドライブから全部取り込むときだけ） */
  const readRef = useRef<string | null>(null);
  const [relinked, setRelinked] = useState<boolean | null>(null);

  // 閉じたとき、読み取りの許可が残っていれば取り消す
  useEffect(
    () => () => {
      if (readRef.current) void driveService.revokeReadAccess(readRef.current);
    },
    [],
  );

  const toItems = (list: Array<{ name: string; load: () => Promise<Blob>; copy?: (name: string) => Promise<string> }>): { items: Item[]; skipped: number } => {
    const items: Item[] = [];
    let skipped = 0;
    for (const f of list) {
      const p = parsePastPhotoName(f.name);
      if (p) items.push({ name: f.name, load: f.load, copy: f.copy, ...p });
      else skipped += 1;
    }
    items.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
    return { items, skipped };
  };

  const fromDrive = async (): Promise<void> => {
    try {
      const token = await driveService.requestReadAccess();
      readRef.current = token;
      setPhase({ kind: "listing" });
      const files = await driveService.listFolderFiles(token, PAST_FOLDER);
      if (!files) {
        setPhase({ kind: "error", message: `ドライブに「${PAST_FOLDER}」というフォルダが見つからなかった` });
        return;
      }
      const { items, skipped } = toItems(
        files.map((f) => ({
          name: f.name,
          load: () => driveService.downloadWithReadAccess(readRef.current ?? token, f.id),
          copy: (name: string) => driveService.copyWithReadAccess(readRef.current ?? token, f.id, name),
        })),
      );
      setPhase({ kind: "ready", items, skipped });
    } catch (e) {
      console.error(e);
      setPhase({ kind: "error", message: "ドライブを読む許可が取れなかった。下の「写真を選ぶ」でも取り込めるよ" });
    }
  };

  /** 終わったら読み取りの許可を取り消す（連携ごと外れるので、つなぎ直してもらう） */
  const dropReadAccess = async (): Promise<void> => {
    const token = readRef.current;
    if (!token) return;
    readRef.current = null;
    await driveService.revokeReadAccess(token);
    setRelinked(false);
  };
  const running = phase.kind === "running";

  // 取り込み中は画面が消えないようにする（使えない端末では何もしない）
  useEffect(() => {
    if (!running) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l), () => undefined);
    return () => {
      void lock?.release();
    };
  }, [running]);

  const pick = (list: FileList | null): void => {
    if (!list || list.length === 0) return;
    setPhase({ kind: "ready", ...toItems(Array.from(list).map((file) => ({ name: file.name, load: async () => file }))) });
  };

  const run = async (items: Item[]): Promise<void> => {
    stopRef.current = false;
    setPhase({ kind: "running", items, done: 0, failed: 0 });
    let done = 0;
    let failed = 0;
    let attachedDays = 0;
    let attachedPhotos = 0;
    try {
      if (!driveService.isSignedIn) await driveService.signIn();
      const existing = await driveService.listPhotoFiles("10n_");
      const refs = new Map<string, Map<number, string>>(); // 日付 → 何枚目 → 写真
      const pending = new Map<string, string[]>();
      let flushing: Promise<void> = Promise.resolve();

      const flush = (): Promise<void> => {
        if (pending.size === 0) return flushing;
        const batch = new Map(pending);
        pending.clear();
        flushing = flushing.then(async () => {
          attachedDays += await attach(batch);
        });
        return flushing;
      };

      const left = new Map<string, number>();
      for (const it of items) left.set(it.date, (left.get(it.date) ?? 0) + 1);

      let next = 0;
      let authLost = false;
      let readLost = false;
      const work = async (): Promise<void> => {
        while (!stopRef.current && !authLost) {
          const it = items[next];
          next += 1;
          if (!it) return;
          try {
            const names = pastPhotoDriveNames(it.name);
            let full = existing.get(names.full);
            const oldThumb = existing.get(names.thumb);
            let ref: string;
            if (full && oldThumb) {
              // 前のやり方（大きい写真と小さい写真の2つを置く）で済んでいる分はそのまま
              ref = joinPhoto(full, oldThumb);
            } else {
              let blob: Blob | null = null;
              if (!full) {
                if (it.copy) {
                  // ドライブの中だけで写す（スマホからの送り直しがいらない）
                  full = await it.copy(names.full);
                } else {
                  blob = await it.load();
                  const big = blob.type === "image/jpeg" && blob.size <= KEEP_ORIGINAL_BYTES ? blob : await shrinkImage(blob);
                  full = await driveService.uploadPhoto(big, names.full);
                }
                existing.set(names.full, full);
              }
              // 一覧用の小さい写真はクラウドにだけ置く（ドライブには置かない）
              const key = `${full}#t`;
              if (!isThumbSaved(key)) {
                blob ??= await it.load();
                await saveThumb(store, key, await shrinkImage(blob, 360, 0.72));
              }
              ref = full;
            }
            const day = refs.get(it.date) ?? new Map<number, string>();
            day.set(it.order, ref);
            refs.set(it.date, day);
            attachedPhotos += 1;
          } catch (e) {
            if (e instanceof DriveAuthError || e instanceof DriveReadAuthError) {
              authLost = true;
              readLost ||= e instanceof DriveReadAuthError;
              return;
            }
            console.error(e);
            failed += 1;
          }
          done += 1;
          const rest = (left.get(it.date) ?? 1) - 1;
          left.set(it.date, rest);
          if (rest === 0) {
            const day = refs.get(it.date);
            if (day && day.size > 0) pending.set(it.date, [...day.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => r));
            if (pending.size >= SAVE_EVERY) void flush();
          }
          setPhase({ kind: "running", items, done, failed });
        }
      };

      await Promise.all(Array.from({ length: WORKERS }, work));
      // 途中でやめた日も、置けた分はつけておく
      for (const [date, day] of refs) {
        if ((left.get(date) ?? 0) > 0 && day.size > 0) pending.set(date, [...day.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => r));
      }
      await flush();
      onFinished();
      if (authLost) {
        setPhase({ kind: "auth", items: items.filter((it) => (left.get(it.date) ?? 0) > 0), done, failed, read: readLost });
        return;
      }
      setPhase({ kind: "done", photos: attachedPhotos, days: attachedDays, failed, stopped: stopRef.current });
      await dropReadAccess();
    } catch (e) {
      console.error(e);
      onFinished();
      if (e instanceof DriveAuthError) {
        setPhase({ kind: "auth", items, done, failed, read: false });
        return;
      }
      setPhase({ kind: "error", message: "途中でうまくいかなかった。電波のあるところで、もう一度取り込めば続きからできるよ" });
      await dropReadAccess();
    }
  };

  const written = new Set(entries.map((e) => e.date));
  const text: React.CSSProperties = { margin: 0, fontSize: "0.88rem", lineHeight: 1.75, color: TEXT_SUB };

  return (
    <div style={modalOverlayStyle} onClick={running ? undefined : onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ margin: "0 0 12px", fontSize: "1.05rem", color: TEXT_MAIN }}>10年日記の写真を取り込む</h2>

        {phase.kind === "pick" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={text}>
              10年日記の「写真」で書き出した写真を、名前の日付（2025_12_6-1 なら 2025年12月6日の1枚目）の日記につけるよ。
            </p>
            <button type="button" onClick={() => void fromDrive()} style={primaryButtonStyle}>
              ドライブの「{PAST_FOLDER}」から全部取り込む
            </button>
            <p style={{ ...text, fontSize: "0.8rem", color: TEXT_MUTED }}>
              このときだけドライブを読む許可を出す（Googleの「確認されていないアプリ」の画面が出たら「詳細」→「移動」）。終わったら許可はすぐ取り消して、ふだんの連携をつなぎ直してもらうよ。
            </p>
            <p style={{ ...text, fontSize: "0.8rem", color: TEXT_MUTED }}>
              ドライブに置いた写真は、選ぶ画面でドライブのフォルダを開いて、1枚長押し →「⋮」→「すべて選択」でまとめて選べる。何回かに分けて選んでも大丈夫。
            </p>
            <button type="button" onClick={() => fileRef.current?.click()} style={secondaryButtonStyle}>
              自分で写真を選ぶ
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                pick(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
        )}

        {phase.kind === "ready" && (() => {
          const days = new Set(phase.items.map((it) => it.date));
          const noDiary = [...days].filter((d) => !written.has(d)).length;
          const first = phase.items[0]?.date.slice(0, 4);
          const last = phase.items[phase.items.length - 1]?.date.slice(0, 4);
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {phase.items.length === 0 ? (
                <p style={text}>日付の名前（2025_12_6-1.jpg のような）の写真が見つからなかった。10年日記の「写真」で書き出したものを選んでね。</p>
              ) : (
                <>
                  <p style={{ ...text, color: TEXT_MAIN }}>
                    {phase.items.length.toLocaleString()}枚（{first === last ? `${first}年` : `${first}〜${last}年`}・{days.size.toLocaleString()}日分）を日記につける？
                  </p>
                  <p style={{ ...text, fontSize: "0.8rem", color: TEXT_MUTED }}>
                    {noDiary > 0 ? `日記が無い日が${noDiary}日あって、その日は写真だけの日記を作るよ。` : ""}
                    {phase.skipped > 0 ? `日付が読めない${phase.skipped}件は飛ばすよ。` : ""}
                    1枚1〜2秒くらい。そのあいだ画面はつけたままにしてね。途中でやめても、同じ写真を選び直せば続きから。
                  </p>
                  <button type="button" onClick={() => void run(phase.items)} style={primaryButtonStyle}>
                    取り込む
                  </button>
                </>
              )}
              <button type="button" onClick={() => setPhase({ kind: "pick" })} style={secondaryButtonStyle}>
                選び直す
              </button>
            </div>
          );
        })()}

        {phase.kind === "running" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ ...text, color: TEXT_MAIN }}>
              {phase.done.toLocaleString()} / {phase.items.length.toLocaleString()}枚
              {phase.failed > 0 && <span style={{ color: DANGER_COLOR }}>（うまくいかなかった {phase.failed}枚）</span>}
            </p>
            <div style={progressTrackStyle}>
              <div style={progressFillStyle((phase.done / Math.max(phase.items.length, 1)) * 100, ACCENT)} />
            </div>
            <p style={{ ...text, fontSize: "0.8rem", color: TEXT_MUTED }}>画面はつけたままにしてね。</p>
            <button type="button" onClick={() => (stopRef.current = true)} style={secondaryButtonStyle}>
              ここでやめる
            </button>
          </div>
        )}

        {phase.kind === "auth" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={text}>
              {phase.read ? "ドライブを読む許可の時間が切れた" : "Googleドライブとの連携が切れた"}。つなぎ直せば続きからやるよ（{phase.done.toLocaleString()}枚まで済み）。
            </p>
            <button
              type="button"
              onClick={() => {
                const again = phase.read
                  ? driveService.requestReadAccess().then((t) => {
                      readRef.current = t;
                    })
                  : driveService.signIn();
                again.then(
                  () => void run(phase.items),
                  () => undefined,
                );
              }}
              style={primaryButtonStyle}
            >
              つなぎ直して続ける
            </button>
          </div>
        )}

        {phase.kind === "listing" && <p style={text}>ドライブの「{PAST_FOLDER}」を見ています…</p>}

        {phase.kind === "done" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ ...text, color: TEXT_MAIN }}>
              {phase.stopped ? "ここまで取り込んだ" : "取り込んだ"}：{phase.photos.toLocaleString()}枚・{phase.days.toLocaleString()}日分の日記
            </p>
            {phase.failed > 0 && (
              <p style={{ ...text, color: DANGER_COLOR }}>{phase.failed}枚はうまくいかなかった。同じ写真をもう一度選べば、その分だけやり直すよ。</p>
            )}
            {phase.stopped && <p style={{ ...text, fontSize: "0.8rem", color: TEXT_MUTED }}>もう一度取り込めば続きから。</p>}
            {relinked === false && (
              <>
                <p style={{ ...text, fontSize: "0.8rem", color: TEXT_MUTED }}>ドライブを読む許可は取り消したよ。写真を見るために、ふだんの連携をつなぎ直してね。</p>
                <button type="button" onClick={() => driveService.signIn().then(() => setRelinked(true), () => undefined)} style={primaryButtonStyle}>
                  ドライブをつなぎ直す
                </button>
              </>
            )}
            {relinked === true && <p style={{ ...text, fontSize: "0.8rem", color: TEXT_MUTED }}>つなぎ直したよ。</p>}
            <button type="button" onClick={onClose} style={primaryButtonStyle}>
              閉じる
            </button>
          </div>
        )}

        {phase.kind === "error" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ ...text, color: DANGER_COLOR }}>{phase.message}</p>
            <button type="button" onClick={onClose} style={secondaryButtonStyle}>
              閉じる
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default PastPhotoImport;
