// src/domain/LifeStore.ts — 画面から見える記録の窓口（中身は src/store/recordStore.ts）
export type { RecordStore as LifeStore } from "../store/recordStore";

/** 毎朝4時のサーバーのバックアップ（2026-12-23）。MYME がドライブに作って、サーバーのサービスアカウントに共有したファイル */
export interface ServerBackupConfig {
  folderId: string;
  backupFileId: string;
  todoFileId: string;
  sharedWith: string;
  startedAt: string;
}
/** サーバーが書く「前回の結果」 */
export interface ServerBackupLast {
  ok: boolean;
  at: string;
  date?: string;
  bytes?: number;
  error?: string;
}

/** ドライブで選んだ、ほかのアプリのファイル（読書記録・人間図鑑）。一度選ぶと「最新を取り込む」と自動取り込みに使う */
export interface DriveLink {
  id: string;
  name: string;
  /** 最後に取り込んだときのファイルの更新日時（ISO） */
  importedModified?: string;
  /** 最後に取り込んだ日時（ISO） */
  importedAt?: string;
  /** そのときの読み方の番号（linkedImport.ts の READ_AS）。読み取る項目を増やしたら、更新がなくても1回だけ読み直す */
  readAs?: number;
}
