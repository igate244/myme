// src/infrastructure/GoogleDriveService.ts
//
// Google ドライブへのバックアップ。
//
// 以前は gapi-script（更新の止まった外部ラッパー）に依存していたが、
// 実際にやっているのは Drive REST API の呼び出しだけなので fetch に置き換えた。
// 認証は index.html で読み込んでいる Google Identity Services（GIS）のトークンだけを使う。
//
// 変更点:
//  * 取得したトークンを sessionStorage に保持するため、再読み込み後も連携が続く
//    （以前はメモリのみで、リロードするたびに自動バックアップが黙って止まっていた）
//  * 401 を受けたら裏で取り直して 1 度だけ再試行する
//  * バックアップフォルダの ID をキャッシュし、アップロードのたびの検索をなくす
//  * 古いバックアップを自動で間引く（以前は 15 分ごとに増え続けていた）

import { GOOGLE_CLIENT_ID } from "../config";
import { staleBackups } from "../domain/backupRetention";
import { mailKey } from "../domain/growthShare";

const CLIENT_ID: string | undefined = GOOGLE_CLIENT_ID;
const SCOPE = "https://www.googleapis.com/auth/drive.file";
/** 過去写真の取り込みのときだけ一時的に使う（終わったら取り消す） */
const READ_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const FOLDER_NAME = "MYME_Backup";
/** 日記の写真の置き場所（2026-12-20〜）。MYMEが作ったフォルダだけ触れる許可なので、MYMEが自分で作る */
export const PHOTO_FOLDER_NAME = "MYME 日記写真";
/** 子どもの作品の写真の置き場所（2026-12-29〜）。日記の写真とは分ける */
export const WORKS_FOLDER_NAME = "MYME 作品";
/** 「MYME 作品」の中の、家族が入れた写真 */
const FAMILY_FOLDER_NAME = "家族から";
export type PhotoPlace = "diary" | "works";
const PLACE_FOLDER: Record<PhotoPlace, string> = { diary: PHOTO_FOLDER_NAME, works: WORKS_FOLDER_NAME };
/** 一度つないだ印（自動でつなぎ直すかどうか） */
const LINKED_KEY = "myme.driveLinked";
const PHOTO_CACHE = "myme-photo-thumbs";
const TOKEN_STORAGE_KEY = "myme.driveToken";
/** 毎朝4時のサーバーのバックアップの置き場所（アプリのバックアップとは別のフォルダ。アプリの「戻す」の一覧には出ない） */
const SERVER_FOLDER_NAME = "MYME 毎朝";
/**
 * MYME のフォルダは全部、この1つの中に置く（2026-12-29 本人「MYMEというフォルダ作ってその下における？トップがごちゃごちゃしてきてる」）。
 * 本人がほかの所に作った同じ名前のフォルダと混ざらないように、名前ではなく MYME だけに見える印（appProperties）で見分ける。
 */
export const HOME_FOLDER_NAME = "MYME";
/** 前から一番上にあったフォルダ。名前は変えない（毎朝の ToDo の知らせが名前で読む） */
const OLD_TOPS = [FOLDER_NAME, PHOTO_FOLDER_NAME, WORKS_FOLDER_NAME, SERVER_FOLDER_NAME];
const HOME_KEY = "myme.driveHome";
/** 前からのフォルダを移し終えた印。移したあとに本人が別の所へ動かしたら、そのままにする */
const TIDIED_KEY = "myme.driveTidied";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const local = {
  get: (k: string): string | null => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string): void => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* 控えられなければ、次も探すだけ */
    }
  },
};
/** 同じ端末で2つ開いていても、「MYME」を探す・作るのは1つずつ（2つできないように） */
const oneAtATime = <T>(name: string, fn: () => Promise<T>): Promise<T> => (typeof navigator !== "undefined" && navigator.locks ? (navigator.locks.request(name, fn) as Promise<T>) : fn());
const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";

// 何を残すかは domain/backupRetention.ts（直近は毎日、それより前は月ごと）

export interface DriveBackupFile {
  id: string;
  name: string;
  createdTime: string;
}

/* ------------------------------- Google Identity Services の最小限の型定義 */

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface TokenClient {
  requestAccessToken(options?: { prompt?: string }): void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }): TokenClient;
  revoke(token: string, done?: () => void): void;
}

declare global {
  interface Window {
    google?: { accounts: { oauth2: GoogleAccountsOAuth2 } };
  }
}

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

const readStoredToken = (): StoredToken | null => {
  try {
    // アプリを閉じても1時間以内なら使えるよう localStorage に（前は sessionStorage で、閉じるたびに切れていた：2026-12-20）
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY) ?? sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { accessToken, expiresAt } = parsed as Record<string, unknown>;
    if (typeof accessToken !== "string" || typeof expiresAt !== "number") return null;
    return expiresAt > Date.now() ? { accessToken, expiresAt } : null;
  } catch {
    // プライベートモード等で sessionStorage が使えない場合は未連携として扱う
    return null;
  }
};

const writeStoredToken = (token: StoredToken | null): void => {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(token));
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // 保存できなくても動作自体は続けられるので無視する
  }
};

export class GoogleDriveService {
  private tokenClient: TokenClient | null = null;
  private token: StoredToken | null = readStoredToken();
  private folderId: string | null = null;
  /** 写真の置き場所ごとのフォルダの id。同時に頼まれても1回だけ探す（フォルダが2つできないように） */
  private photoFolders = new Map<PhotoPlace, Promise<string>>();
  private photoCache = new Map<string, string>();
  private ready = false;
  private initPromise: Promise<void> | null = null;
  private pending: { resolve: () => void; reject: (error: Error) => void } | null = null;
  private listeners = new Set<() => void>();

  get isConfigured(): boolean {
    return typeof CLIENT_ID === "string" && CLIENT_ID.length > 0;
  }

  get isReady(): boolean {
    return this.ready;
  }

  get isSignedIn(): boolean {
    return this.token !== null && this.token.expiresAt > Date.now();
  }

  /** 連携状態が変わったときに呼ばれる購読を登録する。戻り値を呼ぶと解除。 */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private setToken(token: StoredToken | null): void {
    this.token = token;
    writeStoredToken(token);
    if (token) {
      try {
        localStorage.setItem(LINKED_KEY, "1");
      } catch {
        /* 控えられなくても動く */
      }
    }
    this.emit();
  }

  /** 一度でもドライブにつないだことがあるか（自分で解除したら false） */
  get wasLinked(): boolean {
    try {
      return localStorage.getItem(LINKED_KEY) === "1";
    } catch {
      return false;
    }
  }

  /** トークンが切れるまでの残り（ミリ秒）。つながっていなければ 0 */
  get expiresInMs(): number {
    return this.token ? Math.max(0, this.token.expiresAt - Date.now()) : 0;
  }

  /** 画面を出さずに取り直す（取れなければ false）。自動でつなぎ直すときに使う */
  trySilent(): Promise<boolean> {
    return this.signInSilently();
  }

  // 「画面を出さずに取り直す」でも、Google の白い画面が一瞬だけ開いて閉じる。使っている最中に出るとびっくりするので
  // （2026-12-22 本人）、取り直してよいのは「アプリを開いた・戻ってきた直後」と「自分で押した操作の中」だけにする。
  private openedAt = Date.now();
  private userDepth = 0;
  /** アプリを開いた・戻ってきたときに呼ぶ */
  markOpened(): void {
    this.openedAt = Date.now();
  }
  /** 今、取り直し（白い画面が一瞬出る）をしてよいか */
  get canRefreshNow(): boolean {
    return this.userDepth > 0 || Date.now() - this.openedAt < 15_000;
  }
  /** 自分で押した操作（手動のバックアップなど）の中で呼ぶと、その間は取り直してよい */
  async userAction<T>(fn: () => Promise<T>): Promise<T> {
    this.userDepth++;
    try {
      return await fn();
    } finally {
      this.userDepth--;
    }
  }
  private refreshIfAllowed(): Promise<boolean> {
    return this.canRefreshNow ? this.signInSilently() : Promise.resolve(false);
  }

  /** GIS のスクリプト読み込みを待ってトークンクライアントを用意する（何度呼んでも 1 回だけ実行される） */
  init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.doInit().catch((error: unknown) => {
        // 失敗しても次回もう一度試せるようにしておく
        this.initPromise = null;
        throw error;
      });
    }
    return this.initPromise;
  }

  private async doInit(): Promise<void> {
    if (!this.isConfigured) {
      throw new Error("VITE_GOOGLE_CLIENT_ID が設定されていません");
    }
    const oauth2 = await waitForGis();
    this.tokenClient = oauth2.initTokenClient({
      client_id: CLIENT_ID as string,
      scope: SCOPE,
      callback: (response) => {
        const pending = this.pending;
        this.pending = null;

        if (response.error || !response.access_token) {
          pending?.reject(new Error(response.error ?? "アクセストークンを取得できませんでした"));
          return;
        }
        // 期限ぎりぎりで失敗しないよう 60 秒早めに切れる扱いにする
        const lifetimeSec = Math.max((response.expires_in ?? 3600) - 60, 60);
        this.setToken({
          accessToken: response.access_token,
          expiresAt: Date.now() + lifetimeSec * 1000,
        });
        pending?.resolve();
      },
      error_callback: (error) => {
        const pending = this.pending;
        this.pending = null;
        pending?.reject(new Error(error.message ?? "Google との連携がキャンセルされました"));
      },
    });
    this.ready = true;
    this.emit();
  }

  /** 同意画面を出してトークンを取得する。ポップアップが閉じられた場合は reject される。 */
  async signIn(): Promise<void> {
    await this.init();
    await this.requestToken("");
  }

  /** 画面を出さずにトークンを取り直す。取れなければ false。 */
  private async signInSilently(): Promise<boolean> {
    try {
      await this.init();
      await this.requestToken("none");
      return true;
    } catch {
      return false;
    }
  }

  private inflight: { prompt: string; done: Promise<void> } | null = null;

  /** 写真を何枚も同時に開いたときなど、重なった頼みは1回にまとめる（前は2つ目からが失敗していた：2026-12-25） */
  private requestToken(prompt: string): Promise<void> {
    const now = this.inflight;
    if (now) {
      // 画面を出さない取り直しの途中で「つなぐ」を押したら、だめだったときだけ画面を出す
      return now.prompt === prompt || prompt === "none" ? now.done : now.done.catch(() => this.requestToken(prompt));
    }
    const done = this.openTokenWindow(prompt).finally(() => {
      this.inflight = null;
    });
    this.inflight = { prompt, done };
    return done;
  }

  private openTokenWindow(prompt: string): Promise<void> {
    const client = this.tokenClient;
    if (!client) return Promise.reject(new Error("Google 連携の初期化が終わっていません"));

    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending) {
          this.pending = null;
          reject(new Error("認証がタイムアウトしました"));
        }
      }, 120_000);

      this.pending = {
        resolve: () => {
          clearTimeout(timer);
          resolve();
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };

      try {
        client.requestAccessToken({ prompt });
      } catch (error) {
        this.pending = null;
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error("認証を開始できませんでした"));
      }
    });
  }

  signOut(): void {
    const token = this.token;
    if (token && window.google) {
      window.google.accounts.oauth2.revoke(token.accessToken);
    }
    this.folderId = null;
    this.home = null;
    this.photoFolders.clear();
    this.setToken(null);
    try {
      localStorage.removeItem(LINKED_KEY);
    } catch {
      /* 控えられなくても動く */
    }
  }

  /* --------------------------------------------------------------- API 呼び出し */

  private async authorizedFetch(url: string, init: RequestInit = {}, allowRetry = true): Promise<Response> {
    if (!this.isSignedIn && allowRetry) {
      const refreshed = await this.refreshIfAllowed();
      if (!refreshed) throw new DriveAuthError();
    }
    const token = this.token;
    if (!token) throw new DriveAuthError();

    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token.accessToken}`);
    const response = await fetch(url, { ...init, headers });

    if (response.ok) return response;
    const detail = await response.text().catch(() => "");
    // 403 は「許可が無い」だけでなく「混んでいる」「容量がいっぱい」でも返る。それで連携を外さない（2026-12-25）
    const authLost = response.status === 401 || (response.status === 403 && /insufficientPermissions|authError|ACCESS_TOKEN_SCOPE/i.test(detail));
    if (authLost && allowRetry) {
      // 期限切れ・権限エラーのときは 1 度だけ取り直して再試行する
      this.setToken(null);
      const refreshed = await this.refreshIfAllowed();
      if (refreshed) return this.authorizedFetch(url, init, false);
      throw new DriveAuthError();
    }

    throw new Error(`Drive API エラー (${response.status}): ${detail.slice(0, 200)}`);
  }

  /** 今のトークン（無ければ画面を出さずに取り直し、だめなら連携の画面を出す）。ファイル選び（Picker）に使う */
  async accessToken(interactive = true): Promise<string> {
    if (!this.isSignedIn) {
      const ok = interactive ? await this.signInSilently() : await this.refreshIfAllowed();
      if (!ok) {
        if (!interactive) throw new DriveAuthError();
        await this.signIn();
      }
    }
    if (!this.token) throw new DriveAuthError();
    return this.token.accessToken;
  }

  /** ファイル選び（Picker）で選んだほかのアプリのファイルの、名前と更新日時（2026-12-21） */
  async fileMeta(fileId: string): Promise<{ id: string; name: string; modifiedTime: string; trashed?: boolean }> {
    const res = await this.authorizedFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,modifiedTime,trashed`);
    return (await res.json()) as { id: string; name: string; modifiedTime: string; trashed?: boolean };
  }

  async downloadText(fileId: string): Promise<string> {
    const res = await this.authorizedFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
    return res.text();
  }

  async downloadBytes(fileId: string): Promise<ArrayBuffer> {
    const res = await this.authorizedFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
    return res.arrayBuffer();
  }

  /* ------------------------------------------------ 「MYME」フォルダ（ほかのフォルダは全部この中） */

  private home: Promise<string> | null = null;

  /** 「MYME」フォルダの id。無ければ作る。同時に頼まれても1回だけ */
  private homeId(): Promise<string> {
    this.home ??= oneAtATime("myme-drive-home", () => this.findHome()).catch((e: unknown) => {
      this.home = null; // 失敗は覚えない
      throw e;
    });
    return this.home;
  }

  private async driveJson<T>(path: string): Promise<T> {
    return (await (await this.authorizedFetch(`${DRIVE_FILES_URL}${path}`)).json()) as T;
  }

  private async findHome(): Promise<string> {
    const known = local.get(HOME_KEY);
    if (known) {
      const f = await this.driveJson<{ trashed?: boolean }>(`/${encodeURIComponent(known)}?fields=id,trashed`).catch((e: unknown) => {
        if (e instanceof Error && e.message.includes("(404)")) return null;
        throw e;
      });
      if (f && !f.trashed) return known;
    }
    // ほかの端末が先に作っていたら、それを使う（いくつかあれば、いちばん古いもの）
    const q = `mimeType='${FOLDER_MIME}' and appProperties has { key='mymeHome' and value='1' } and trashed=false`;
    const found = await this.driveJson<{ files?: Array<{ id?: string }> }>(`?q=${encodeURIComponent(q)}&orderBy=createdTime&fields=${encodeURIComponent("files(id)")}&spaces=drive`);
    const id = found.files?.[0]?.id ?? (await this.makeFolder({ name: HOME_FOLDER_NAME, appProperties: { mymeHome: "1" } }));
    local.set(HOME_KEY, id);
    return id;
  }

  private async makeFolder(meta: Record<string, unknown>): Promise<string> {
    const r = await this.authorizedFetch(`${DRIVE_FILES_URL}?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...meta, mimeType: FOLDER_MIME }) });
    const id = ((await r.json()) as { id?: string }).id;
    if (!id) throw new Error("ドライブにフォルダを作れなかった");
    return id;
  }

  /**
   * 一番上に並んでいた MYME のフォルダを「MYME」の中へ移す（1回だけ）。置き場所を変えるだけで、中身・名前・id はそのまま。
   * 途中で失敗したら、次につながった時に残りだけ移す。もう中にあるもの・本人が別の所へ動かしたものには触らない。
   * shared：サーバーに共有してあるファイル。移したあとも共有が残っているかを見て、外れていたら付け直す
   */
  tidyFolders(shared: { ids: string[]; account: string } | null): Promise<void> {
    this.tidying ??= oneAtATime("myme-drive-tidy", () => this.moveOldFolders(shared)).finally(() => {
      this.tidying = null;
    });
    return this.tidying;
  }
  private tidying: Promise<void> | null = null;

  private async moveOldFolders(shared: { ids: string[]; account: string } | null): Promise<void> {
    if (local.get(TIDIED_KEY) === "1" || !this.isSignedIn) return;
    const names = OLD_TOPS.map((n) => `name='${n}'`).join(" or ");
    const found = (await this.driveJson<{ files?: Array<{ id?: string; parents?: string[] }> }>(`?q=${encodeURIComponent(`mimeType='${FOLDER_MIME}' and (${names}) and trashed=false`)}&fields=${encodeURIComponent("files(id,parents)")}&pageSize=100&spaces=drive`)).files ?? [];
    if (found.length > 0) {
      const home = await this.homeId();
      // 「MYME」と同じ所（一番上）にあるものだけを移す
      const top = (await this.driveJson<{ parents?: string[] }>(`/${encodeURIComponent(home)}?fields=parents`)).parents?.[0];
      for (const f of found) {
        const at = f.parents?.[0];
        if (!f.id || at === home || at !== top) continue;
        await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(f.id)}?addParents=${encodeURIComponent(home)}&removeParents=${encodeURIComponent(at ?? "root")}&fields=id,parents`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
      }
    }
    for (const id of shared?.ids ?? []) {
      const list = (await this.driveJson<{ permissions?: Array<{ emailAddress?: string; role?: string }> }>(`/${encodeURIComponent(id)}/permissions?fields=${encodeURIComponent("permissions(emailAddress,role)")}`)).permissions ?? [];
      if (shared && !list.some((p) => p.emailAddress?.toLowerCase() === shared.account.toLowerCase() && p.role === "writer")) await this.shareServerBackupFiles([id], shared.account);
    }
    local.set(TIDIED_KEY, "1");
  }

  private async getFolderId(): Promise<string> {
    if (this.folderId) return this.folderId;

    const query = [
      "mimeType='application/vnd.google-apps.folder'",
      `name='${FOLDER_NAME.replace(/'/g, "\\'")}'`,
      "trashed=false",
    ].join(" and ");

    const searchUrl = `${DRIVE_FILES_URL}?q=${encodeURIComponent(query)}&fields=${encodeURIComponent("files(id,name)")}&spaces=drive`;
    const searchResponse = await this.authorizedFetch(searchUrl);
    const searchResult = (await searchResponse.json()) as { files?: Array<{ id?: string }> };

    const existingId = searchResult.files?.[0]?.id;
    if (existingId) {
      this.folderId = existingId;
      return existingId;
    }

    this.folderId = await this.makeFolder({ name: FOLDER_NAME, parents: [await this.homeId()] });
    return this.folderId;
  }

  /* ------------------------------------------------ 毎朝4時のサーバーのバックアップ用のファイル */

  /** 作ったファイルを、サーバーのアカウントに編集者で共有し直す（アカウントが変わったとき） */
  async shareServerBackupFiles(ids: string[], shareWith: string): Promise<void> {
    for (const id of ids) {
      await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}/permissions?sendNotificationEmail=false&fields=id`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "writer", type: "user", emailAddress: shareWith }),
      });
    }
  }

  /** フォルダ「MYME 毎朝」と2つのファイルを作り、サーバーのサービスアカウントに編集者で共有する（押した操作の中で呼ぶ） */
  async setupServerBackupFiles(shareWith: string): Promise<{ folderId: string; backupFileId: string; todoFileId: string }> {
    const make = async (meta: Record<string, unknown>, content: string, mime: string): Promise<string> => {
      const boundary = `myme-${Date.now().toString(36)}`;
      const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ ...meta, mimeType: mime.split(";")[0] })}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n${content}\r\n--${boundary}--`;
      const r = await this.authorizedFetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id`, { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body });
      const id = ((await r.json()) as { id?: string }).id;
      if (!id) throw new Error("ドライブにファイルを作れなかった");
      return id;
    };
    const share = async (id: string): Promise<void> => {
      await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}/permissions?sendNotificationEmail=false&fields=id`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "writer", type: "user", emailAddress: shareWith }),
      });
    };
    const folderId = await this.makeFolder({ name: SERVER_FOLDER_NAME, parents: [await this.homeId()] });
    const backupFileId = await make({ name: "MYME_毎朝バックアップ.json", parents: [folderId] }, "{}", "application/json");
    const todoFileId = await make({ name: "MYME_ToDo.txt", parents: [folderId] }, "まだ書き出していない\n", "text/plain; charset=UTF-8");
    await share(backupFileId);
    await share(todoFileId);
    return { folderId, backupFileId, todoFileId };
  }

  /* ------------------------------------------------ 家族が入れる写真の置き場所 */
  //
  // サーバーは自分では本人のドライブに新しいファイルを作れない（容量を持っていない）。
  // MYME が「MYME 作品」の中の「家族から」に空のファイルを先に作っておき、フォルダごとサーバーのアカウントに書き込みを許す。
  // 「MYME 作品」のほうは、本人が入れた写真を家族に見せるために、読むことだけを許す。日記の写真などのフォルダは許さない。

  /** フォルダ1つを、サーバーのアカウントに許す。もう許してあれば何もしない */
  private async letServer(id: string, account: string, role: "reader" | "writer"): Promise<void> {
    const list = (await this.driveJson<{ permissions?: Array<{ emailAddress?: string; role?: string }> }>(`/${encodeURIComponent(id)}/permissions?fields=${encodeURIComponent("permissions(emailAddress,role)")}`)).permissions ?? [];
    if (list.some((p) => p.emailAddress?.toLowerCase() === account.toLowerCase() && (p.role === role || p.role === "writer"))) return;
    await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}/permissions?sendNotificationEmail=false&fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, type: "user", emailAddress: account }),
    });
  }

  /** v3.21 までにサーバーのアカウントに付けた「読む」を、ファイル1つだけ外す（リンクで載せた動画）。ほかの人への共有には触らない */
  async stopReadOne(id: string, account: string): Promise<void> {
    const list = (await this.driveJson<{ permissions?: Array<{ id?: string; emailAddress?: string; role?: string }> }>(`/${encodeURIComponent(id)}/permissions?fields=${encodeURIComponent("permissions(id,emailAddress,role)")}`)).permissions ?? [];
    const p = list.find((x) => x.emailAddress?.toLowerCase() === account.toLowerCase() && x.role === "reader");
    if (p?.id) await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}/permissions/${encodeURIComponent(p.id)}`, { method: "DELETE" });
  }

  /**
   * ファイル1つだけ、1人に「見る」を許す（お知らせのメールは出さない）。返り値：付けた許しの id。
   * もとから見られる人なら "own"、本人が共有を変えられない動画（持ち主がほかの人など）なら "shut"
   */
  async letLook(id: string, email: string): Promise<string> {
    const f = await this.driveJson<{ capabilities?: { canShare?: boolean } }>(`/${encodeURIComponent(id)}?fields=${encodeURIComponent("capabilities(canShare)")}`);
    if (f.capabilities?.canShare !== true) return "shut";
    const list = (await this.driveJson<{ permissions?: Array<{ emailAddress?: string; type?: string }> }>(`/${encodeURIComponent(id)}/permissions?fields=${encodeURIComponent("permissions(emailAddress,type)")}`)).permissions ?? [];
    if (list.some((p) => p.type === "user" && mailKey(p.emailAddress ?? "") === mailKey(email))) return "own";
    const r = await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}/permissions?sendNotificationEmail=false&fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "reader", type: "user", emailAddress: email }),
    });
    const made = ((await r.json()) as { id?: string }).id;
    if (!made) throw new Error("見る許可を付けられなかった");
    return made;
  }
  /** letLook で付けた許しだけを外す。本人があとで「編集者」などに変えていたら、さわらない */
  async stopLook(id: string, permission: string): Promise<void> {
    const list = (await this.driveJson<{ permissions?: Array<{ id?: string; role?: string }> }>(`/${encodeURIComponent(id)}/permissions?fields=${encodeURIComponent("permissions(id,role)")}`)).permissions ?? [];
    if (list.some((p) => p.id === permission && p.role === "reader")) await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(id)}/permissions/${encodeURIComponent(permission)}`, { method: "DELETE" });
  }

  /** 「MYME 作品」と、その中の「家族から」を用意して、サーバーのアカウントに許す。もうあれば、許してあるかだけ確かめる */
  async familyFolder(known: string | undefined, account: string): Promise<string> {
    const works = await this.getPhotoFolderId("works");
    await this.letServer(works, account, "reader");
    let id: string | undefined;
    if (known) {
      const f = await this.driveJson<{ trashed?: boolean }>(`/${encodeURIComponent(known)}?fields=id,trashed`).catch((e: unknown) => {
        if (e instanceof Error && e.message.includes("(404)")) return null;
        throw e;
      });
      if (f && !f.trashed) id = known;
    }
    if (!id) {
      const q = `mimeType='${FOLDER_MIME}' and appProperties has { key='mymeFamily' and value='1' } and trashed=false`;
      const found = await this.driveJson<{ files?: Array<{ id?: string }> }>(`?q=${encodeURIComponent(q)}&orderBy=createdTime&fields=${encodeURIComponent("files(id)")}&spaces=drive`);
      id = found.files?.[0]?.id ?? (await this.makeFolder({ name: FAMILY_FOLDER_NAME, parents: [works], appProperties: { mymeFamily: "1" } }));
    }
    await this.letServer(id, account, "writer");
    return id;
  }

  /** 中身の無いファイルを1つ作る。家族の写真が入る時に、名前も変わる */
  async emptyFile(folderId: string): Promise<string> {
    const r = await this.authorizedFetch(`${DRIVE_FILES_URL}?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "（これから家族の写真が入る）", mimeType: "image/jpeg", parents: [folderId] }) });
    const id = ((await r.json()) as { id?: string }).id;
    if (!id) throw new Error("ドライブにファイルを作れなかった");
    return id;
  }

  /* ------------------------------------------------------------ 日記の写真 */

  private getPhotoFolderId(place: PhotoPlace = "diary"): Promise<string> {
    const known = this.photoFolders.get(place);
    if (known) return known;
    const found = this.findPhotoFolder(PLACE_FOLDER[place]).catch((e: unknown) => {
      this.photoFolders.delete(place); // 失敗は覚えない
      throw e;
    });
    this.photoFolders.set(place, found);
    return found;
  }

  private async findPhotoFolder(name: string): Promise<string> {
    const query = ["mimeType='application/vnd.google-apps.folder'", `name='${name}'`, "trashed=false"].join(" and ");
    const res = await this.authorizedFetch(`${DRIVE_FILES_URL}?q=${encodeURIComponent(query)}&fields=${encodeURIComponent("files(id)")}&spaces=drive`);
    const found = ((await res.json()) as { files?: Array<{ id?: string }> }).files?.[0]?.id;
    if (found) return found;
    return this.makeFolder({ name, parents: [await this.homeId()] });
  }

  /* ---------------------------------------- 過去写真の取り込みだけの、一時的な読み取り許可 */
  //
  // ふだんは MYME が作ったファイルしか触れない（drive.file）。過去写真を本人のフォルダから取り込むときだけ
  // 「ドライブを読む」許可（drive.readonly）を別に取り、終わったらすぐ取り消す（取り消すと連携ごと切れるので、つなぎ直してもらう）。
  // この許可のトークンはメモリにだけ持ち、保存しない。

  /** 読み取りの許可を取る（同意画面が出る。押した操作の中で呼ぶこと） */
  async requestReadAccess(): Promise<string> {
    const oauth2 = await waitForGis();
    return new Promise<string>((resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: CLIENT_ID as string,
        scope: READ_SCOPE,
        callback: (response) => {
          if (response.error || !response.access_token) reject(new Error(response.error ?? "読み取りの許可が取れませんでした"));
          else resolve(response.access_token);
        },
        error_callback: (error) => reject(new Error(error.message ?? "読み取りの許可がキャンセルされました")),
      });
      client.requestAccessToken({ prompt: "" });
    });
  }

  /** 読み取りの許可を取り消す。連携ごと切れるので、ふだんの連携もいったん外れる */
  revokeReadAccess(readToken: string): Promise<void> {
    return new Promise((resolve) => {
      const done = (): void => {
        this.folderId = null;
        this.home = null;
        this.photoFolders.clear();
        this.setToken(null);
        resolve();
      };
      if (window.google) window.google.accounts.oauth2.revoke(readToken, done);
      else done();
    });
  }

  private async readFetch(readToken: string, url: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${readToken}`);
    const res = await fetch(url, { ...init, headers });
    if (res.status === 401 || res.status === 403) throw new DriveReadAuthError();
    if (!res.ok) throw new Error(`Drive API エラー (${res.status})`);
    return res;
  }

  /** 名前のフォルダの中のファイル（id・名前）を全部 */
  async listFolderFiles(readToken: string, folderName: string): Promise<Array<{ id: string; name: string }> | null> {
    const fq = `mimeType='application/vnd.google-apps.folder' and name='${folderName.replace(/'/g, "\\'")}' and trashed=false`;
    const found = (await (await this.readFetch(readToken, `${DRIVE_FILES_URL}?q=${encodeURIComponent(fq)}&fields=${encodeURIComponent("files(id)")}&spaces=drive`)).json()) as { files?: Array<{ id?: string }> };
    const folders = (found.files ?? []).map((f) => f.id).filter((id): id is string => typeof id === "string");
    if (folders.length === 0) return null;
    const out: Array<{ id: string; name: string }> = [];
    for (const folder of folders) {
      const q = `'${folder}' in parents and trashed=false`;
      let pageToken = "";
      do {
        const url = `${DRIVE_FILES_URL}?q=${encodeURIComponent(q)}&fields=${encodeURIComponent("nextPageToken,files(id,name)")}&pageSize=1000&spaces=drive${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
        const res = (await (await this.readFetch(readToken, url)).json()) as { nextPageToken?: string; files?: Array<{ id?: string; name?: string }> };
        for (const f of res.files ?? []) if (f.id && f.name) out.push({ id: f.id, name: f.name });
        pageToken = res.nextPageToken ?? "";
      } while (pageToken);
    }
    return out;
  }

  /**
   * 本人のフォルダの写真を、ドライブの中だけで「MYME 日記写真」へ写す（スマホを通さないので速い）。
   * MYMEが作ったファイルになるので、許可を取り消したあともMYMEから読める。写した id を返す
   */
  async copyWithReadAccess(readToken: string, fileId: string, name: string): Promise<string> {
    const folderId = await this.getPhotoFolderId();
    const res = await this.readFetch(readToken, `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}/copy?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, parents: [folderId] }),
    });
    const id = ((await res.json()) as { id?: string }).id;
    if (!id) throw new Error("写真を写せませんでした");
    return id;
  }

  async downloadWithReadAccess(readToken: string, fileId: string): Promise<Blob> {
    return (await this.readFetch(readToken, `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`)).blob();
  }

  /** 写真のフォルダにある、名前が prefix で始まるファイル（名前→id）。過去写真の続きからに使う */
  async listPhotoFiles(prefix: string): Promise<Map<string, string>> {
    const folderId = await this.getPhotoFolderId();
    const map = new Map<string, string>();
    const q = `'${folderId}' in parents and trashed=false and name contains '${prefix.replace(/'/g, "\\'")}'`;
    let pageToken = "";
    do {
      const url = `${DRIVE_FILES_URL}?q=${encodeURIComponent(q)}&fields=${encodeURIComponent("nextPageToken,files(id,name)")}&pageSize=1000&spaces=drive${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
      const res = (await (await this.authorizedFetch(url)).json()) as { nextPageToken?: string; files?: Array<{ id?: string; name?: string }> };
      for (const f of res.files ?? []) if (f.id && f.name && f.name.startsWith(prefix)) map.set(f.name, f.id);
      pageToken = res.nextPageToken ?? "";
    } while (pageToken);
    return map;
  }

  /** その日の日記に足した写真・動画（名前が「日付_」で始まるもの）。日記につながっていないものを探すのに使う */
  async listDiaryFiles(date: string): Promise<Array<{ id: string; name: string }>> {
    const folderId = await this.getPhotoFolderId();
    const q = `'${folderId}' in parents and trashed=false and name contains '${date}_'`;
    const url = `${DRIVE_FILES_URL}?q=${encodeURIComponent(q)}&fields=${encodeURIComponent("files(id,name)")}&pageSize=1000&spaces=drive`;
    const res = (await (await this.authorizedFetch(url)).json()) as { files?: Array<{ id?: string; name?: string }> };
    return (res.files ?? []).flatMap((f) => (f.id && f.name?.startsWith(`${date}_`) ? [{ id: f.id, name: f.name }] : []));
  }

  /** 大きいファイル（動画・元の大きさの写真）を置く。5MBを超えると1回の送りでは置けないので、続きから送れる形（resumable）で送る */
  async uploadLargeFile(blob: Blob, fileName: string, place: PhotoPlace = "diary"): Promise<string> {
    const folderId = await this.getPhotoFolderId(place);
    const type = blob.type || "video/mp4";
    const start = await this.authorizedFetch(`${DRIVE_UPLOAD_URL}?uploadType=resumable&fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": type, "X-Upload-Content-Length": String(blob.size) },
      body: JSON.stringify({ name: fileName, mimeType: type, parents: [folderId] }),
    });
    const location = start.headers.get("Location");
    if (!location) throw new Error("大きいファイルを送る準備ができませんでした");
    const res = await fetch(location, { method: "PUT", headers: { "Content-Type": type }, body: blob });
    if (!res.ok) throw new Error(`大きいファイルを置けませんでした (${res.status})`);
    const id = ((await res.json()) as { id?: string }).id;
    if (!id) throw new Error("大きいファイルを置けませんでした");
    return id;
  }

  /**
   * とても大きいファイル（子どもの成長の動画）を、少しずつ区切って置く。途中で切れても、次は続きから送れる。
   * saved は前に keep に渡した、続きを送るための印
   */
  async uploadInParts(blob: Blob, fileName: string, place: PhotoPlace, saved: string | undefined, keep: (session: string) => Promise<void>): Promise<string> {
    const PART = 16 * 1024 * 1024;
    const put = async (url: string, range: string, body?: Blob): Promise<{ id?: string; at?: number }> => {
      const res = await fetch(url, { method: "PUT", headers: { "Content-Range": range }, ...(body ? { body } : {}) });
      if (res.status === 308) {
        const m = /-(\d+)$/.exec(res.headers.get("Range") ?? "");
        return m ? { at: Number(m[1]) + 1 } : {};
      }
      if (!res.ok) throw new Error(`大きいファイルを置けませんでした (${res.status})`);
      const { id } = (await res.json()) as { id?: string };
      if (!id) throw new Error("大きいファイルを置けませんでした");
      return { id };
    };
    let url = saved;
    let at = 0;
    if (url) {
      // どこまで届いているか聞く。答えが読めなければ、はじめから
      const s = await put(url, `bytes */${blob.size}`).catch((e: unknown) => {
        if (e instanceof TypeError) throw e; // 電波が無い
        return {} as { id?: string; at?: number };
      });
      if (s.id) return s.id;
      if (s.at === undefined) url = undefined;
      else at = s.at;
    }
    if (!url) {
      const folderId = await this.getPhotoFolderId(place);
      const type = blob.type || "video/mp4";
      const start = await this.authorizedFetch(`${DRIVE_UPLOAD_URL}?uploadType=resumable&fields=id`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": type, "X-Upload-Content-Length": String(blob.size) },
        body: JSON.stringify({ name: fileName, mimeType: type, parents: [folderId] }),
      });
      url = start.headers.get("Location") ?? undefined;
      if (!url) throw new Error("大きいファイルを送る準備ができませんでした");
      await keep(url);
    }
    for (;;) {
      const to = Math.min(blob.size, at + PART);
      const s = await put(url, `bytes ${at}-${to - 1}/${blob.size}`, blob.slice(at, to));
      if (s.id) return s.id;
      at = s.at ?? to; // 届いた所の印を読めない時は、全部届いたとして次へ（ちがっていれば向こうが断る）
    }
  }

  /** ドライブの中で写す（日記の動画を、子どもの成長の側へ。スマホには落とさない） */
  async copyInto(fileId: string, name: string, place: PhotoPlace): Promise<string> {
    const folderId = await this.getPhotoFolderId(place);
    const res = await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}/copy?fields=id`, { method: "POST", headers: { "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify({ name, parents: [folderId] }) });
    const { id } = (await res.json()) as { id?: string };
    if (!id) throw new Error("ドライブの中で写せませんでした");
    return id;
  }

  async sizeAndType(fileId: string): Promise<{ size: number; type: string }> {
    const m = await this.driveJson<{ size?: string; mimeType?: string }>(`/${encodeURIComponent(fileId)}?fields=size,mimeType`);
    return { size: Number(m.size ?? 0), type: m.mimeType ?? "" };
  }

  /** 途中から読むための頼み方（動画の再生。videoStream） */
  async askRange(fileId: string, from: number, to: number): Promise<{ url: string; headers: Record<string, string> }> {
    return { url: `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`, headers: { Authorization: `Bearer ${await this.accessToken(false)}`, Range: `bytes=${from}-${to - 1}` } };
  }

  /** 写真を1枚ドライブに置いて、その id を返す */
  async uploadPhoto(blob: Blob, fileName: string, place: PhotoPlace = "diary"): Promise<string> {
    const folderId = await this.getPhotoFolderId(place);
    const boundary = `myme-${Date.now().toString(36)}`;
    const metadata = { name: fileName, mimeType: blob.type || "image/jpeg", parents: [folderId] };
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${metadata.mimeType}\r\n\r\n`,
      blob,
      `\r\n--${boundary}--`,
    ]);
    const res = await this.authorizedFetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id`, {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    });
    const id = ((await res.json()) as { id?: string }).id;
    if (!id) throw new Error("写真を置けませんでした");
    return id;
  }

  /** 端末に控えた小さい写真（無ければ null。ドライブには取りに行かない） */
  async cachedThumb(key: string): Promise<string | null> {
    const mem = this.photoCache.get(key);
    if (mem) return mem;
    if (!("caches" in window)) return null;
    try {
      const hit = await (await caches.open(PHOTO_CACHE)).match(`https://myme-photo.invalid/${encodeURIComponent(key)}`);
      if (!hit) return null;
      const url = URL.createObjectURL(await hit.blob());
      this.photoCache.set(key, url);
      return url;
    } catch {
      return null;
    }
  }

  /** 小さい写真を端末に控えて、画面に出せるアドレスを返す */
  async keepThumb(key: string, blob: Blob): Promise<string> {
    if ("caches" in window) {
      try {
        await (await caches.open(PHOTO_CACHE)).put(`https://myme-photo.invalid/${encodeURIComponent(key)}`, new Response(blob, { headers: { "Content-Type": blob.type || "image/jpeg" } }));
      } catch {
        /* 控えられなくても出せる */
      }
    }
    const url = URL.createObjectURL(blob);
    this.photoCache.set(key, url);
    return url;
  }

  /** ドライブの写真をそのまま読む（控えない） */
  async photoBlob(fileId: string): Promise<Blob> {
    return (await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`)).blob();
  }

  /**
   * 写真を読んで、画面に出せるアドレス（blob:）を返す。
   * 小さい写真（一覧用、1枚20KBほど）は端末にも控えて（Cache Storage）、次からはドライブに取りに行かない。
   * 大きい写真は押したときだけ読み、開いている間だけ覚えておく。
   */
  async photoUrl(fileId: string, keepOnDevice = false): Promise<string> {
    const cached = this.photoCache.get(fileId);
    if (cached) return cached;
    const key = `https://myme-photo.invalid/${encodeURIComponent(fileId)}`;
    let blob: Blob | null = null;
    if (keepOnDevice && "caches" in window) {
      try {
        const hit = await (await caches.open(PHOTO_CACHE)).match(key);
        if (hit) blob = await hit.blob();
      } catch {
        /* 控えが使えなくても読める */
      }
    }
    if (!blob) {
      const res = await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`);
      blob = await res.blob();
      if (keepOnDevice && "caches" in window) {
        try {
          await (await caches.open(PHOTO_CACHE)).put(key, new Response(blob, { headers: { "Content-Type": blob.type || "image/jpeg" } }));
        } catch {
          /* 容量いっぱいなどは気にしない */
        }
      }
    }
    const url = URL.createObjectURL(blob);
    this.photoCache.set(fileId, url);
    return url;
  }

  async uploadBackup(fileName: string, content: string): Promise<void> {
    const folderId = await this.getFolderId();
    const boundary = `myme-${Date.now().toString(36)}`;
    const metadata = { name: fileName, mimeType: "application/json", parents: [folderId] };

    const body =
      `--${boundary}\r\n` +
      "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
      `${content}\r\n` +
      `--${boundary}--`;

    await this.authorizedFetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id`, {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    });

    await this.pruneBackups();
  }

  async listBackups(): Promise<DriveBackupFile[]> {
    const folderId = await this.getFolderId();
    const query = `'${folderId}' in parents and trashed=false`;
    const out: DriveBackupFile[] = [];
    let pageToken: string | undefined;
    // 月ごとの分がたまって100件を超えても全部取れるように、ページを順にたどる
    for (let i = 0; i < 20; i++) {
      const url =
        `${DRIVE_FILES_URL}?q=${encodeURIComponent(query)}` +
        `&fields=${encodeURIComponent("nextPageToken,files(id,name,createdTime)")}` +
        "&orderBy=createdTime desc&pageSize=100&spaces=drive" +
        (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "");
      const response = await this.authorizedFetch(url);
      const result = (await response.json()) as { nextPageToken?: string; files?: Array<Partial<DriveBackupFile>> };
      for (const file of result.files ?? []) {
        if (typeof file.id === "string" && typeof file.name === "string" && typeof file.createdTime === "string") out.push({ id: file.id, name: file.name, createdTime: file.createdTime });
      }
      pageToken = result.nextPageToken;
      if (!pageToken) return out;
    }
    throw new Error("バックアップの一覧を取りきれませんでした");
  }

  async downloadBackup(fileId: string): Promise<unknown> {
    const response = await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`);
    return response.json();
  }

  /** 世代の残し方（直近は毎日、それより前は月ごと）に合わないものを削除する */
  private async pruneBackups(): Promise<void> {
    try {
      const files = await this.listBackups();
      const stale = staleBackups(files);
      for (const file of stale) {
        await this.authorizedFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(file.id)}`, { method: "DELETE" }, false);
      }
    } catch {
      // 間引きに失敗してもバックアップ自体は成功しているので握りつぶす
    }
  }
}

/** 認証が切れていて、利用者の操作なしには復帰できない状態 */
export class DriveAuthError extends Error {
  constructor() {
    super("Google との連携が切れています。もう一度連携してください。");
    this.name = "DriveAuthError";
  }
}

/** 一時的な読み取りの許可が切れた（1時間で切れる） */
export class DriveReadAuthError extends Error {
  constructor() {
    super("ドライブを読む許可が切れました");
    this.name = "DriveReadAuthError";
  }
}

/** GIS のスクリプト（index.html で読み込み）が使えるようになるまで待つ */
const waitForGis = (timeoutMs = 15_000): Promise<GoogleAccountsOAuth2> =>
  new Promise((resolve, reject) => {
    const started = Date.now();
    const check = (): void => {
      const oauth2 = window.google?.accounts?.oauth2;
      if (oauth2) {
        resolve(oauth2);
        return;
      }
      if (Date.now() - started > timeoutMs) {
        reject(new Error("Google のスクリプトを読み込めませんでした"));
        return;
      }
      setTimeout(check, 100);
    };
    check();
  });

export const driveService = new GoogleDriveService();
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") driveService.markOpened();
  });
}
