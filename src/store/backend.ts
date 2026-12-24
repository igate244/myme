// src/store/backend.ts — 保存先（クラウド／端末）の共通の約束と、手元の写し
//
// 画面は「手元の写し」をその場で読む（読み込み中を出さない）。写しは保存先が変わるたびに新しくなる。
// 書くときは「今の中身 → 次の中身」の関数を渡す。古い一覧で丸ごと上書きして記録を消さないための決まり：
//   * 関数には、必ず保存先で確かめた今の中身が渡る（確かめられないときは書かずにエラーにする）
//   * 同じ文書への書き込みは1つずつ順番に通す
//   * 保存が終わる前でも、画面には直したあとの形をすぐ出す
import type { BatchOp, Change, Doc, Rows, Table } from "./tables";
import { same } from "./tables";

export interface Backend {
  readonly kind: "local" | "cloud";
  /** ログインした人を伝える（人が変わったら手元の写しを捨てる） */
  start(uid: string): void;
  /** 手元の写し。まだ読めていなければ null */
  rows(table: Table): Rows | null;
  /** 読めなかったときの理由 */
  failure(table: Table): unknown;
  /** 読み始める（何度呼んでもいい） */
  watch(table: Table): void;
  /** 読めるまで待つ。読めなかったらエラー */
  ready(table: Table): Promise<void>;
  subscribe(listener: (table: Table) => void): () => void;
  change(table: Table, id: string, fn: Change): Promise<void>;
  /** 保存先から新しく読み直す（バックアップ・件数の確認用。手元の控えは使わない） */
  fetchAll(table: Table): Promise<Rows>;
  /** たくさんまとめて書く。届くまで待つ（電波が要る） */
  writeAll(ops: BatchOp[], onProgress?: (done: number, total: number) => void): Promise<void>;
  /** 写真の小さい版（1枚ずつ。写しは持たない） */
  getThumb(id: string): Promise<string | null>;
  saveThumb(id: string, dataUrl: string): Promise<void>;
}

const EMPTY: Rows = new Map();

/** 手元の写し。「保存先の中身」に「まだ書き終わっていない変更」を重ねて見せる */
export abstract class Mirror {
  private base = new Map<Table, Map<string, Doc>>();
  private pending = new Map<Table, Map<string, Change[]>>();
  private views = new Map<Table, Rows>();
  private listeners = new Set<(table: Table) => void>();

  rows(table: Table): Rows | null {
    const base = this.base.get(table);
    if (!base) return null;
    const cached = this.views.get(table);
    if (cached) return cached;
    const waiting = this.pending.get(table);
    let view: Rows = base;
    if (waiting && waiting.size > 0) {
      const next = new Map(base);
      for (const [id, changes] of waiting) {
        let doc = next.get(id) ?? null;
        for (const fn of changes) {
          try {
            doc = fn(doc);
          } catch {
            /* 書くときに同じエラーが出て、呼んだ側に伝わる */
          }
        }
        if (doc) next.set(id, doc);
        else next.delete(id);
      }
      view = next;
    } else {
      view = new Map(base);
    }
    this.views.set(table, view);
    return view;
  }

  subscribe(listener: (table: Table) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  protected notify(table: Table): void {
    this.views.delete(table);
    for (const l of [...this.listeners]) l(table);
  }

  protected resetMirror(): void {
    const tables = [...this.base.keys()];
    this.base.clear();
    this.pending.clear();
    this.views.clear();
    for (const t of tables) this.notify(t);
  }

  protected hasBase(table: Table): boolean {
    return this.base.has(table);
  }

  protected baseRows(table: Table): Rows {
    return this.base.get(table) ?? EMPTY;
  }

  protected setBase(table: Table, rows: Map<string, Doc>): void {
    this.base.set(table, rows);
    this.notify(table);
  }

  /** 1件ずつの変化を入れる。中身が変わっていなければ画面には知らせない。silent のときは戻り値で伝える */
  protected patchBase(table: Table, edits: Array<{ id: string; value: Doc | null }>, silent = false): boolean {
    const base = this.base.get(table);
    if (!base) return false;
    let changed = false;
    for (const { id, value } of edits) {
      const old = base.get(id);
      if (value === null) changed = base.delete(id) || changed;
      else if (!old || !same(old, value)) {
        base.set(id, value);
        changed = true;
      }
    }
    if (changed && !silent) this.notify(table);
    return changed;
  }

  protected addPending(table: Table, id: string, fn: Change): void {
    const m = this.pending.get(table) ?? new Map<string, Change[]>();
    m.set(id, [...(m.get(id) ?? []), fn]);
    this.pending.set(table, m);
    if (this.hasBase(table)) this.notify(table);
  }

  /** 書き終わった（またはあきらめた）変更を外し、書いた中身を写しに入れる。画面への知らせは1回だけ */
  protected finishPending(table: Table, id: string, fn: Change, written?: { value: Doc | null }): void {
    const m = this.pending.get(table);
    const list = (m?.get(id) ?? []).filter((x) => x !== fn);
    if (list.length > 0) m?.set(id, list);
    else m?.delete(id);
    if (written) this.patchBase(table, [{ id, value: written.value }], true);
    if (this.hasBase(table)) this.notify(table);
  }
}
