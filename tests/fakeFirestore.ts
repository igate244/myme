// Firestore の SDK のうち使っている関数だけを、メモリ上で真似る（テストと画面確認で使う）
//
// 本物と同じにしてある所：
//   * 書いたものは自分の画面にすぐ見える。サーバーに届くのは後（latency）。届いたら Promise が終わる
//   * 見張り（onSnapshot）は、端末の控えがあれば先に fromCache で知らせ、サーバーの返事が来たらもう一度知らせる
//   * 電波が無いとき（online=false）、getDoc は控えから。控えにも無ければ unavailable のエラー。書き込みはつながるまで終わらない
type Doc = Record<string, unknown>;
type Ref = { path: string; id: string };
type Listener = { col: string; synced: boolean; last: Map<string, string>; told: string; next: (s: unknown) => void };

const DELETE = { __delete: true };
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const parentOf = (path: string): string => path.slice(0, path.lastIndexOf("/"));
const idOf = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

export class FakeFirestore {
  server = new Map<string, Doc>();
  /** 端末の控え（前に開いたときに読んだもの） */
  cache = new Map<string, Doc>();
  online = true;
  latency = 0;
  /** この書き込みは失敗させる（ルールで断られたとき） */
  reject: ((path: string) => boolean) | null = null;
  writes: string[] = [];
  reads = 0;
  private pending: Array<{ path: string; value: Doc | null }> = [];
  private listeners = new Set<Listener>();
  private waiting: Array<() => void> = [];

  setOnline(v: boolean): void {
    this.online = v;
    if (v) for (const go of this.waiting.splice(0)) go();
  }

  private async trip(): Promise<void> {
    if (!this.online) await new Promise<void>((r) => this.waiting.push(r));
    await new Promise<void>((r) => setTimeout(r, this.latency));
  }

  private view(col: string, synced: boolean): Map<string, Doc> {
    const out = new Map<string, Doc>();
    for (const [p, d] of synced ? this.server : this.cache) if (parentOf(p) === col) out.set(p, d);
    for (const w of this.pending) {
      if (parentOf(w.path) !== col) continue;
      if (w.value) out.set(w.path, w.value);
      else out.delete(w.path);
    }
    return out;
  }

  private emit(l: Listener): void {
    const docs = this.view(l.col, l.synced);
    const changes: unknown[] = [];
    const now = new Map<string, string>();
    for (const [p, d] of docs) {
      const json = JSON.stringify(d);
      now.set(p, json);
      if (l.last.get(p) !== json) changes.push({ type: l.last.has(p) ? "modified" : "added", doc: this.docSnap(p, d) });
    }
    for (const p of l.last.keys()) if (!now.has(p)) changes.push({ type: "removed", doc: this.docSnap(p, null) });
    const meta = String(l.synced);
    if (changes.length === 0 && l.told === meta) return;
    l.last = now;
    l.told = meta;
    l.next({
      metadata: { fromCache: !l.synced, hasPendingWrites: this.pending.length > 0 },
      docs: [...docs].map(([p, d]) => this.docSnap(p, d)),
      empty: docs.size === 0,
      size: docs.size,
      docChanges: () => changes,
    });
  }

  private emitAll(col: string): void {
    for (const l of this.listeners) if (l.col === col) this.emit(l);
  }

  private docSnap(path: string, d: Doc | null, fromCache = false): unknown {
    return { id: idOf(path), ref: { path, id: idOf(path) }, exists: () => d !== null, data: () => (d ? clone(d) : undefined), metadata: { fromCache } };
  }

  private async send(ops: Array<{ path: string; value: Doc | null }>): Promise<void> {
    const mine = ops.map((o) => ({ path: o.path, value: o.value === null ? null : clone(o.value) }));
    this.pending.push(...mine);
    const cols = new Set(mine.map((o) => parentOf(o.path)));
    queueMicrotask(() => cols.forEach((c) => this.emitAll(c)));
    await this.trip();
    this.pending = this.pending.filter((p) => !mine.includes(p));
    const bad = this.reject && mine.some((o) => this.reject!(o.path));
    if (!bad) {
      for (const o of mine) {
        this.writes.push(o.path);
        for (const m of [this.server, this.cache]) {
          if (o.value) m.set(o.path, o.value);
          else m.delete(o.path);
        }
      }
    }
    cols.forEach((c) => this.emitAll(c));
    if (bad) throw Object.assign(new Error("permission-denied"), { code: "permission-denied" });
  }

  /** ほかの端末で書かれたことにする */
  remote(path: string, value: Doc | null): void {
    if (value) this.server.set(path, clone(value));
    else this.server.delete(path);
    if (this.online) setTimeout(() => this.emitAll(parentOf(path)), this.latency);
  }

  mod = {
    collection: (_db: unknown, ...p: string[]) => ({ path: p.join("/") }),
    doc: (_db: unknown, ...p: string[]): Ref => ({ path: p.join("/"), id: p[p.length - 1] }),
    query: (c: { path: string }, ...w: Array<(id: string) => boolean>) => ({ path: c.path, where: (id: string) => w.every((f) => f(id)) }),
    where: (_f: unknown, _op: string, v: string) => (id: string) => id >= v,
    documentId: () => "__name__",
    deleteField: () => DELETE,
    getDoc: async (ref: Ref): Promise<unknown> => {
      if (!this.online) {
        const d = this.view(parentOf(ref.path), false).get(ref.path);
        if (!d) throw Object.assign(new Error("client is offline"), { code: "unavailable" });
        return this.docSnap(ref.path, d, true);
      }
      await this.trip();
      this.reads += 1;
      return this.docSnap(ref.path, this.view(parentOf(ref.path), true).get(ref.path) ?? null);
    },
    getDocs: async (c: { path: string; where?: (id: string) => boolean }): Promise<unknown> => {
      await this.trip();
      const docs = [...this.view(c.path, true)].filter(([p]) => !c.where || c.where(idOf(p)));
      this.reads += docs.length;
      return { docs: docs.map(([p, d]) => this.docSnap(p, d)), size: docs.length, empty: docs.length === 0 };
    },
    getDocsFromServer: async (c: { path: string }): Promise<unknown> => {
      if (!this.online) throw Object.assign(new Error("client is offline"), { code: "unavailable" });
      return this.mod.getDocs(c);
    },
    setDoc: (ref: Ref, v: Doc, opts?: { merge?: boolean }): Promise<void> => {
      const cur = opts?.merge ? (this.view(parentOf(ref.path), true).get(ref.path) ?? {}) : {};
      return this.send([{ path: ref.path, value: { ...clone(cur), ...clone(v) } }]);
    },
    deleteDoc: (ref: Ref): Promise<void> => this.send([{ path: ref.path, value: null }]),
    writeBatch: () => {
      const ops: Array<{ path: string; value: Doc | null }> = [];
      return {
        set: (ref: Ref, v: Doc) => void ops.push({ path: ref.path, value: v }),
        delete: (ref: Ref) => void ops.push({ path: ref.path, value: null }),
        commit: () => this.send(ops),
      };
    },
    onSnapshot: (c: { path: string }, _opts: unknown, next: (s: unknown) => void, _err: (e: unknown) => void): (() => void) => {
      const l: Listener = { col: c.path, synced: false, last: new Map(), told: "", next };
      this.listeners.add(l);
      queueMicrotask(() => this.listeners.has(l) && !l.synced && this.view(c.path, false).size > 0 && this.emit(l));
      void this.trip().then(() => {
        if (!this.listeners.has(l)) return;
        l.synced = true;
        this.emit(l);
      });
      return () => void this.listeners.delete(l);
    },
    initializeFirestore: () => ({}),
    getFirestore: () => ({}),
    persistentLocalCache: () => ({}),
    persistentMultipleTabManager: () => ({}),
  };
}
