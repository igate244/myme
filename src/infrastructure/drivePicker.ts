// src/infrastructure/drivePicker.ts — Google のファイル選び（Picker）で、ほかのアプリがドライブに置いたファイルを1つ選ぶ（2026-12-21）
//
// MYME のドライブの権限は drive.file（MYME が作ったファイルと、本人がこの画面で選んだファイルだけ読める）。
// ここで一度選ぶと、そのファイルはずっと読めるようになる。読書記録アプリも人間図鑑も同じファイルを上書きしていくので、
// 一度選べば、あとは「最新を取り込む」（とアプリを開いたときの自動）でいつもその時の最新が読める。権限は広げない。
import { GOOGLE_CLIENT_ID } from "../config";
import { driveService } from "./GoogleDriveService";

/** OAuth クライアントのプロジェクト番号（Picker で選んだファイルを drive.file で読めるようにするのに要る） */
const APP_ID = GOOGLE_CLIENT_ID.split("-")[0];

export interface PickedFile {
  id: string;
  name: string;
}

let loading: Promise<void> | null = null;
const loadPicker = (): Promise<void> => {
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const w = window as unknown as { gapi?: { load: (name: string, cb: { callback: () => void; onerror: () => void }) => void } };
    const go = (): void => w.gapi!.load("picker", { callback: () => resolve(), onerror: () => reject(new Error("ファイル選びを読み込めなかった")) });
    if (w.gapi) return go();
    const s = document.createElement("script");
    s.src = "https://apis.google.com/js/api.js";
    s.onload = go;
    s.onerror = () => reject(new Error("ファイル選びを読み込めなかった"));
    document.head.appendChild(s);
  }).catch((e: unknown) => {
    loading = null;
    throw e;
  });
  return loading;
};

interface PickOptions {
  mimeTypes: string;
  title: string;
  /** ファイル名をしぼって開く */
  query?: string;
  /** このファイルだけを出して開く */
  only?: string;
  /** 小さい絵を並べて出す */
  grid?: boolean;
  /** いくつも選べるようにする */
  multi?: boolean;
}

/** ドライブのファイルを選ぶ。やめたら null */
const pickFiles = async ({ mimeTypes, title, query, only, grid, multi }: PickOptions): Promise<PickedFile[] | null> => {
  const token = await driveService.accessToken();
  await loadPicker();
  const g = (window as unknown as { google: { picker: any } }).google.picker;
  return new Promise<PickedFile[] | null>((resolve) => {
    const view = new g.DocsView(g.ViewId.DOCS).setMimeTypes(mimeTypes).setMode(grid ? g.DocsViewMode.GRID : g.DocsViewMode.LIST);
    if (only) view.setFileIds(only);
    if (query) view.setQuery(query);
    const builder = new g.PickerBuilder()
      .setAppId(APP_ID)
      .setOAuthToken(token)
      .addView(view)
      .setLocale("ja")
      .setTitle(title)
      .setCallback((data: { action: string; docs?: Array<{ id: string; name: string }> }) => {
        if (data.action === g.Action.PICKED && data.docs?.[0]) resolve(data.docs.map((d) => ({ id: d.id, name: d.name })));
        else if (data.action === g.Action.CANCEL) resolve(null);
      });
    if (multi) builder.enableFeature(g.Feature.MULTISELECT_ENABLED);
    builder.build().setVisible(true);
  });
};

/** JSON ファイルを1つ選ぶ。やめたら null。query でファイル名をしぼって開く */
export const pickDriveFile = async (query: string): Promise<PickedFile | null> =>
  (await pickFiles({ mimeTypes: "application/json,text/plain", title: "取り込むファイルを選ぶ", query }))?.[0] ?? null;

/** 動画を1本選ぶ。id が分かっていれば、その動画だけを出す（リンクを貼った時）。選んだ1本だけ、MYME が読めるようになる */
export const pickDriveMovie = async (only: string | null): Promise<PickedFile | null> =>
  (await pickFiles({ mimeTypes: "video/mp4,video/quicktime,video/3gpp,video/x-m4v", title: only ? "この動画を押して「選択」" : "載せる動画を選ぶ", grid: true, ...(only ? { only } : {}) }))?.[0] ?? null;

/** CSV を選ぶ（いくつでも）。アプリによって CSV の種類の名前が違うので、よくあるものを並べる */
export const pickDriveCsv = (): Promise<PickedFile[] | null> =>
  pickFiles({ mimeTypes: "text/csv,text/comma-separated-values,application/csv,application/vnd.ms-excel,text/plain,application/octet-stream", title: "マネフォのCSVを選ぶ（いくつでも）", multi: true });
