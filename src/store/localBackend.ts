// src/store/localBackend.ts — 保存先がこの端末だけ（IndexedDB）のとき。画面確認用の ?demo もこれ
//
// 端末の中の置き方（infrastructure/db.ts）は前からのまま変えない。画面からはクラウドと同じ表・同じ形に見せる：
//   * 日記：端末では1件ずつ（diary）→ 月ごと（diaryMonths）に見せる
//   * プロフィール：userProfile → settings/profile
//   * 読書記録・AIへの質問・日記の要約・家計：appSettings に1つずつ丸ごと → 1件ずつに見せる
import { byMonth } from "../domain/diary";
import { normalizeDiaryEntry, type DiaryEntry } from "../domain/models";
import { db } from "../infrastructure/db";
import { Mirror, type Backend } from "./backend";
import { clean, type BatchOp, type Change, type Doc, type Rows, type Table } from "./tables";

/** 持ち主の印（userId）が付いている表。ほかのアカウントの分は見せない */
const OWNED = new Set<Table>(["lifeLogs", "bucketList", "strategies", "companions", "experiments", "legacies", "counterItems", "favorites"]);
/** appSettings に丸ごと入っているもの（設定としては見せない） */
const PACKED = new Set(["readingLog", "selfAsk", "diaryIndex", "moneyMonths"]);
const THUMB = "thumb:";

/* eslint-disable @typescript-eslint/no-explicit-any */
const plain = (table: Table): any => (db as any)[table];

const setting = async (id: string): Promise<unknown> => (await db.appSettings.get(id))?.value;
const obj = (v: unknown): Doc => (v && typeof v === "object" && !Array.isArray(v) ? (v as Doc) : {});
const list = (v: unknown): Doc[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Doc[]) : []);

export class LocalBackend extends Mirror implements Backend {
  readonly kind = "local" as const;
  private uid = "";
  private loading = new Map<Table, Promise<void>>();
  private failures = new Map<Table, unknown>();
  private queue: Promise<unknown> = Promise.resolve();

  start(uid: string): void {
    if (this.uid === uid) return;
    this.uid = uid;
    this.loading.clear();
    this.failures.clear();
    this.resetMirror();
  }

  failure(table: Table): unknown {
    return this.failures.get(table);
  }

  watch(table: Table): void {
    if (this.loading.has(table)) return;
    this.failures.delete(table);
    const uid = this.uid;
    const p = this.load(table).then(
      (rows) => {
        if (this.uid === uid) this.setBase(table, rows);
      },
      (e: unknown) => {
        console.error(`端末の ${table} を読めませんでした`, e);
        this.loading.delete(table);
        this.failures.set(table, e);
        this.notify(table);
        throw e;
      },
    );
    p.catch(() => undefined);
    this.loading.set(table, p);
  }

  ready(table: Table): Promise<void> {
    this.watch(table);
    return this.loading.get(table) ?? Promise.reject(this.failures.get(table));
  }

  private async load(table: Table): Promise<Map<string, Doc>> {
    const rows = new Map<string, Doc>();
    switch (table) {
      case "settings": {
        const ids = (await db.appSettings.toCollection().primaryKeys()).filter((k) => !k.startsWith(THUMB) && !PACKED.has(k));
        for (const row of await db.appSettings.bulkGet(ids)) if (row) rows.set(row.id, { value: row.value });
        const profile = await db.userProfile.get(this.uid);
        if (profile) rows.set("profile", { value: profile });
        const importedAt = obj(await setting("readingLog")).importedAt;
        if (importedAt) rows.set("readingLogMeta", { value: { importedAt } });
        return rows;
      }
      case "diaryMonths": {
        const entries = (await db.diary.toArray()).map(normalizeDiaryEntry).filter((e): e is DiaryEntry => e !== null);
        for (const [month, es] of byMonth(entries)) rows.set(month, { entries: es });
        return rows;
      }
      case "diaryIndex": {
        for (const [id, item] of Object.entries(obj(await setting("diaryIndex")))) {
          const month = String(obj(item).d ?? "").slice(0, 7);
          const items = (rows.get(month)?.items as Doc | undefined) ?? {};
          rows.set(month, { items: { ...items, [id]: item } });
        }
        return rows;
      }
      case "readingLog":
        for (const b of list(obj(await setting("readingLog")).books)) rows.set(String(b.id), b);
        return rows;
      case "selfAsk":
        for (const r of list(await setting("selfAsk"))) rows.set(String(r.id), r);
        return rows;
      case "moneyMonths":
        for (const [month, list] of Object.entries(obj(await setting("moneyMonths")))) rows.set(month, { rows: list });
        return rows;
      case "bodyRatings":
        return rows; // 調子は端末だけの保存には無い
      default: {
        const all: Doc[] = OWNED.has(table) ? await plain(table).where("userId").equals(this.uid).toArray() : await plain(table).toArray();
        for (const r of all) rows.set(String(r.id), r);
        return rows;
      }
    }
  }

  async change(table: Table, id: string, fn: Change): Promise<void> {
    this.addPending(table, id, fn);
    const run = this.queue
      .catch(() => undefined)
      .then(async () => {
        let written: { value: Doc | null } | undefined;
        try {
          await this.ready(table);
          const now = this.baseRows(table).get(id) ?? null;
          const result = fn(now);
          if (result === now) return;
          const next = result === null ? null : clean(result);
          await db.transaction("rw", db.tables, () => this.persist([{ table, id, value: next }]));
          written = { value: next };
        } finally {
          this.finishPending(table, id, fn, written);
        }
      });
    this.queue = run;
    await run;
  }

  /** 端末の置き方に直して書く（トランザクションの中で呼ぶ） */
  private async persist(ops: BatchOp[]): Promise<void> {
    // 足す・直すを先に、消すをあとに（途中で止まっても記録が欠けないように）
    const ordered = [...ops.filter((o) => o.value !== null), ...ops.filter((o) => o.value === null)];
    const packed = new Map<string, Map<string, Doc>>();
    const pack = (table: "readingLog" | "selfAsk" | "diaryIndex" | "moneyMonths"): Map<string, Doc> => {
      const m = packed.get(table) ?? new Map(this.baseRows(table));
      packed.set(table, m);
      return m;
    };
    let importedAt: unknown;
    for (const { table, id, value } of ordered) {
      if (table === "settings") {
        if (id === "profile") {
          if (value) await db.userProfile.put({ ...(value.value as any), id: this.uid });
          else await db.userProfile.delete(this.uid);
        } else if (id === "readingLogMeta") {
          importedAt = obj(value?.value).importedAt;
          pack("readingLog");
        } else if (value) await db.appSettings.put({ id, value: value.value });
        else await db.appSettings.delete(id);
      } else if (table === "diaryMonths") {
        const entries = (Array.isArray(value?.entries) ? value.entries : []) as DiaryEntry[];
        if (entries.length > 0) await db.diary.bulkPut(entries);
        const keep = new Set(entries.map((e) => e.id));
        const inMonth = await db.diary.where("date").startsWith(id).toArray();
        await db.diary.bulkDelete(inMonth.filter((e) => !keep.has(e.id)).map((e) => e.id));
      } else if (table === "readingLog" || table === "selfAsk" || table === "diaryIndex" || table === "moneyMonths") {
        const m = pack(table);
        if (value) m.set(id, value);
        else m.delete(id);
      } else if (table === "bodyRatings") {
        /* 端末だけの保存には無い */
      } else if (value) await plain(table).put(table === "counterLogs" ? { ...value, id: Number(id) } : value);
      else await plain(table).delete(table === "counterLogs" ? Number(id) : id);
    }
    for (const [name, rows] of packed) {
      if (name === "readingLog") {
        const old = obj(await setting("readingLog"));
        await db.appSettings.put({ id: name, value: { books: [...rows.values()], importedAt: importedAt ?? old.importedAt } });
      } else if (name === "selfAsk") await db.appSettings.put({ id: name, value: [...rows.values()] });
      else if (name === "moneyMonths") await db.appSettings.put({ id: name, value: Object.fromEntries([...rows].map(([m, d]) => [m, d.rows])) });
      else await db.appSettings.put({ id: name, value: Object.assign({}, ...[...rows.values()].map((r) => obj(r.items))) });
    }
  }

  async fetchAll(table: Table): Promise<Rows> {
    return this.load(table);
  }

  async writeAll(ops: BatchOp[], onProgress?: (done: number, total: number) => void): Promise<void> {
    const run = this.queue
      .catch(() => undefined)
      .then(async () => {
        const tables = [...new Set(ops.map((o) => o.table))];
        // 読書記録の日付（設定）を書くときは、本の一覧も手元に要る
        await Promise.all([...new Set<Table>([...tables, "readingLog"])].map((t) => this.ready(t)));
        const cleaned = ops.map((o) => ({ ...o, value: o.value === null ? null : clean(o.value) }));
        await db.transaction("rw", db.tables, () => this.persist(cleaned));
        for (const t of tables) this.patchBase(t, cleaned.filter((o) => o.table === t).map((o) => ({ id: o.id, value: o.value })));
        onProgress?.(ops.length, ops.length);
      });
    this.queue = run;
    await run;
  }

  async getThumb(id: string): Promise<string | null> {
    const v = await setting(`${THUMB}${id}`);
    return typeof v === "string" ? v : null;
  }

  async saveThumb(id: string, dataUrl: string): Promise<void> {
    await db.appSettings.put({ id: `${THUMB}${id}`, value: dataUrl });
  }
}
