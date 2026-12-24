// src/store/cloudBackend.ts — 保存先がクラウド（Firestore）のとき
//
// 表ごとに1つだけ見張り（onSnapshot）を置く。開き直しても変わった分だけ届くので、速くて通信も少ない。
// 電波が無いときは Firestore の端末の控えで読み書きし、つながったら送られる。
import { loadAuth, loadFirestore } from "../infrastructure/firebaseClient";
import { Mirror, type Backend } from "./backend";
import { clean, type BatchOp, type Change, type Doc, type Rows, type Table } from "./tables";

/* eslint-disable @typescript-eslint/no-explicit-any */

type Sdk = { db: any; mod: any };

export interface CloudDeps {
  uid(): Promise<string | null>;
  firestore(): Promise<Sdk>;
  /** この端末で、その表を最後まで読んだことがあるか（無ければ、端末の控えは一部だけかもしれない） */
  syncedBefore(table: Table): boolean;
  markSynced(table: Table): void;
}

const SYNCED_KEY = "myme.syncedTables";
const syncedTables = (): string[] => {
  try {
    return (localStorage.getItem(SYNCED_KEY) ?? "").split(",").filter(Boolean);
  } catch {
    return [];
  }
};

const realDeps: CloudDeps = {
  uid: async () => (await loadAuth()).auth.currentUser?.uid ?? null,
  firestore: loadFirestore,
  syncedBefore: (table) => syncedTables().includes(table),
  markSynced: (table) => {
    const list = syncedTables();
    if (list.includes(table)) return;
    try {
      localStorage.setItem(SYNCED_KEY, [...list, table].join(","));
    } catch {
      /* 控えられなければ、次もサーバーの返事を待つだけ */
    }
  },
};

interface Watching {
  stop?: () => void;
  /** サーバーの中身と合っていると分かっている */
  synced: boolean;
  promise: Promise<void>;
  resolve: () => void;
  reject: (e: unknown) => void;
  timer?: ReturnType<typeof setTimeout>;
}

/** 控えが空・一部だけかもしれないときに、サーバーの返事を待つ長さ */
const UNSURE_WAIT_MS = 5000;
/** 電波が弱いとき、今の中身の確認を待つ長さ（控えがあるときだけ、これで見切って控えに足す） */
const CONFIRM_WAIT_MS = 4000;
/** 書き込みが届くのを待つ長さ。届く前でも端末の控えには入っている */
const SETTLE_MS = 2500;
/** 1回のまとめ書き：500件・10MB まで。余裕をもって切る */
const BATCH_OPS = 400;
const BATCH_BYTES = 4_000_000;

export class CloudBackend extends Mirror implements Backend {
  readonly kind = "cloud" as const;
  private deps: CloudDeps;
  private uid: string | null = null;
  private watching = new Map<Table, Watching>();
  private failures = new Map<Table, unknown>();
  /** 「今の中身」を確かめてある文書 */
  private confirmed = new Set<string>();
  private queues = new Map<string, Promise<unknown>>();
  /** 少し待っても届かず、あとで失敗した書き込みを知らせる先 */
  onLateFailure: (error: unknown) => void = () => undefined;

  constructor(deps: CloudDeps = realDeps) {
    super();
    this.deps = deps;
  }

  start(uid: string): void {
    if (this.uid === uid) return;
    for (const w of this.watching.values()) {
      clearTimeout(w.timer);
      w.stop?.();
    }
    this.watching.clear();
    this.failures.clear();
    this.confirmed.clear();
    this.resetMirror();
    this.uid = uid;
  }

  /** 長く裏にいたあとは、ほかの端末で変わっているかもしれないので、次に書くときに確かめ直す */
  distrust(): void {
    this.confirmed.clear();
    for (const w of this.watching.values()) w.synced = false;
  }

  failure(table: Table): unknown {
    return this.failures.get(table);
  }

  private async ctx(): Promise<Sdk & { uid: string }> {
    const uid = await this.deps.uid();
    if (!uid) throw new Error("ログインが確認できません");
    return { ...(await this.deps.firestore()), uid };
  }

  watch(table: Table): void {
    if (this.watching.has(table)) return;
    let resolve = (): void => undefined;
    let reject: (e: unknown) => void = () => undefined;
    const promise = new Promise<void>((ok, ng) => {
      resolve = ok;
      reject = ng;
    });
    promise.catch(() => undefined);
    const w: Watching = { synced: false, promise, resolve, reject };
    this.watching.set(table, w);
    this.failures.delete(table);
    const alive = (): boolean => this.watching.get(table) === w;
    const fail = (e: unknown): void => {
      if (!alive()) return;
      console.error(`クラウドの ${table} を読めませんでした`, e);
      clearTimeout(w.timer);
      this.watching.delete(table); // 次に開いたときにやり直す
      this.failures.set(table, e);
      w.reject(e);
      this.notify(table);
    };
    void this.ctx().then(({ db, mod, uid }) => {
      if (!alive()) return;
      let fromCache = true;
      w.stop = mod.onSnapshot(
        mod.collection(db, "users", uid, table),
        { includeMetadataChanges: true },
        (snap: any) => {
          if (!alive()) return;
          const all = (): Map<string, Doc> => new Map(snap.docs.map((d: any) => [String(d.id), d.data() as Doc]));
          const sure = !snap.metadata.fromCache || (!snap.empty && this.deps.syncedBefore(table));
          if (this.hasBase(table)) {
            this.patchBase(table, snap.docChanges().map((c: any) => ({ id: String(c.doc.id), value: c.type === "removed" ? null : (c.doc.data() as Doc) })));
          } else if (sure) {
            this.setBase(table, all());
          } else {
            // 控えが空か、一部だけかもしれない：サーバーの返事を少し待ち、来なければある分だけ出す
            // （書くときは今の中身を必ず確かめるので、これで記録が消えることはない）
            clearTimeout(w.timer);
            w.timer = setTimeout(() => {
              if (!alive() || this.hasBase(table)) return;
              this.setBase(table, all());
              w.resolve();
            }, UNSURE_WAIT_MS);
          }
          if (!snap.metadata.fromCache) {
            clearTimeout(w.timer);
            this.deps.markSynced(table);
          }
          if (fromCache && !snap.metadata.fromCache) w.synced = true;
          fromCache = snap.metadata.fromCache === true;
          if (this.hasBase(table)) w.resolve();
        },
        fail,
      );
    }, fail);
  }

  ready(table: Table): Promise<void> {
    this.watch(table);
    return this.watching.get(table)?.promise ?? Promise.reject(this.failures.get(table) ?? new Error("読み込めませんでした"));
  }

  /** 保存先の今の中身。確かめられないときはエラー（空だと思い込んで上書きしない） */
  private async current(sdk: Sdk, ref: unknown, table: Table, id: string): Promise<Doc | null> {
    const key = `${table}/${id}`;
    const mirrored = this.hasBase(table);
    if (mirrored && (this.watching.get(table)?.synced || this.confirmed.has(key))) return this.baseRows(table).get(id) ?? null;
    const read = (async (): Promise<Doc | null> => {
      const snap = await sdk.mod.getDoc(ref);
      if (snap.metadata?.fromCache !== true) this.confirmed.add(key);
      return snap.exists() ? (snap.data() as Doc) : null;
    })();
    if (!mirrored) return read;
    // 手元の控えはある：電波が弱くて返事が来ないときは、控えに足して先へ進む（待っている間に閉じると消えるため）
    let timer: ReturnType<typeof setTimeout> | undefined;
    const giveUp = new Promise<Doc | null>((resolve) => {
      timer = setTimeout(() => resolve(this.baseRows(table).get(id) ?? null), CONFIRM_WAIT_MS);
    });
    try {
      return await Promise.race([read.catch(() => this.baseRows(table).get(id) ?? null), giveUp]);
    } finally {
      clearTimeout(timer);
    }
  }

  async change(table: Table, id: string, fn: Change): Promise<void> {
    const key = `${table}/${id}`;
    this.addPending(table, id, fn);
    let sent: Promise<unknown> | undefined;
    const before = this.queues.get(key) ?? Promise.resolve();
    const run = before
      .catch(() => undefined)
      .then(async () => {
        let written: { value: Doc | null } | undefined;
        try {
          const { uid, ...sdk } = await this.ctx();
          const ref = sdk.mod.doc(sdk.db, "users", uid, table, id);
          const now = await this.current(sdk, ref, table, id);
          const result = fn(now);
          if (result === now) return;
          const next = result === null ? null : clean(result);
          sent = next === null ? sdk.mod.deleteDoc(ref) : sdk.mod.setDoc(ref, next);
          written = { value: next };
        } finally {
          this.finishPending(table, id, fn, written);
        }
      });
    this.queues.set(key, run);
    try {
      await run;
    } finally {
      if (this.queues.get(key) === run) this.queues.delete(key);
    }
    if (sent) await this.settle(sent);
  }

  /** 書き込みがサーバーに届くのを少しだけ待つ。電波が無いと終わらないので、待ちすぎない */
  private async settle(write: Promise<unknown>): Promise<void> {
    let late = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    write.catch((e: unknown) => {
      console.error("クラウドへの書き込みに失敗しました", e);
      if (late) this.onLateFailure(e);
    });
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        late = true;
        resolve();
      }, SETTLE_MS);
    });
    try {
      await Promise.race([write, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchAll(table: Table): Promise<Rows> {
    const { db, mod, uid } = await this.ctx();
    const snap = await mod.getDocsFromServer(mod.collection(db, "users", uid, table));
    return new Map(snap.docs.map((d: any) => [String(d.id), d.data() as Doc]));
  }

  async writeAll(ops: BatchOp[], onProgress?: (done: number, total: number) => void): Promise<void> {
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("今は電波が無いみたい。つながっているときにやってね");
    const { db, mod, uid } = await this.ctx();
    let part: BatchOp[] = [];
    let bytes = 0;
    let done = 0;
    const flush = async (): Promise<void> => {
      if (part.length === 0) return;
      const batch = mod.writeBatch(db);
      for (const op of part) {
        const ref = mod.doc(db, "users", uid, op.table, op.id);
        if (op.value === null) batch.delete(ref);
        else batch.set(ref, op.value);
      }
      const sending = part;
      part = [];
      bytes = 0;
      await batch.commit();
      const tables = new Set(sending.map((o) => o.table));
      for (const t of tables) this.patchBase(t, sending.filter((o) => o.table === t).map((o) => ({ id: o.id, value: o.value })));
      done += sending.length;
      onProgress?.(done, ops.length);
    };
    for (const op of ops) {
      const value = op.value === null ? null : clean(op.value);
      const size = value === null ? 100 : JSON.stringify(value).length * 3; // 日本語は1文字3バイト
      if (part.length >= BATCH_OPS || (part.length > 0 && bytes + size > BATCH_BYTES)) await flush();
      part.push({ ...op, value });
      bytes += size;
    }
    await flush();
  }

  async getThumb(id: string): Promise<string | null> {
    const { db, mod, uid } = await this.ctx();
    const snap = await mod.getDoc(mod.doc(db, "users", uid, "photoThumbs", id));
    const data = snap.exists() ? snap.data()?.data : null;
    return typeof data === "string" ? data : null;
  }

  async saveThumb(id: string, dataUrl: string): Promise<void> {
    const { db, mod, uid } = await this.ctx();
    await this.settle(mod.setDoc(mod.doc(db, "users", uid, "photoThumbs", id), { data: dataUrl }));
  }
}
