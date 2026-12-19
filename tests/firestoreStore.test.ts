// クラウド（Firestore）版の保存：写す → 数える → 書き出す、が端末内と同じ中身になるか（Firestore は手元の偽物で代用）
import { test } from "node:test";
import assert from "node:assert/strict";
import { FirestoreLifeStore, CLOUD_COLLECTIONS } from "../src/infrastructure/FirestoreLifeStore.ts";
import { parseBackup } from "../src/domain/backup.ts";

/** Firestore の SDK のうち使っている関数だけを、メモリ上で真似る */
export const fakeFirestore = () => {
  const docs = new Map<string, unknown>();
  const pathOf = (...parts: string[]) => parts.join("/");
  const snapOf = (prefix: string) => {
    const list = [...docs.entries()]
      .filter(([k]) => k.startsWith(prefix + "/") && !k.slice(prefix.length + 1).includes("/"))
      .map(([k, v]) => ({ id: k.split("/").pop(), ref: { path: k }, data: () => structuredClone(v) }));
    return { docs: list, size: list.length };
  };
  const clean = (v: unknown) => JSON.parse(JSON.stringify(v)); // undefined を落とす（ignoreUndefinedProperties の代わり）
  const mod = {
    collection: (_db: unknown, ...p: string[]) => ({ path: pathOf(...p) }),
    doc: (_db: unknown, ...p: string[]) => ({ path: pathOf(...p) }),
    getDocs: async (c: { path: string }) => snapOf(c.path),
    getDocsFromServer: async (c: { path: string }) => snapOf(c.path),
    getDoc: async (d: { path: string }) => ({ exists: () => docs.has(d.path), data: () => structuredClone(docs.get(d.path)) }),
    setDoc: async (d: { path: string }, v: unknown) => void docs.set(d.path, clean(v)),
    deleteDoc: async (d: { path: string }) => void docs.delete(d.path),
    writeBatch: () => {
      const ops: Array<() => void> = [];
      return {
        set: (d: { path: string }, v: unknown) => ops.push(() => docs.set(d.path, clean(v))),
        delete: (d: { path: string }) => ops.push(() => docs.delete(d.path)),
        commit: async () => ops.forEach((op) => op()),
      };
    },
  };
  return { docs, mod };
};

const storeWithFake = () => {
  const fake = fakeFirestore();
  const store = new FirestoreLifeStore();
  (store as unknown as { ctx: () => Promise<unknown> }).ctx = async () => ({ db: {}, mod: fake.mod, uid: "me" });
  return { store, fake };
};

const sample = {
  profile: { id: "me", name: "つよし" },
  lifeLog: [{ id: "a", date: "2020-01-01", title: "転職", tags: [], createdAt: 1 }, { id: "b", date: "2021-01-01", title: "引っ越し", tags: ["family"], createdAt: 2 }],
  bucketList: [{ id: "q", title: "旅", status: "todo", checklist: [{ id: "c", label: "予約", isDone: true }] }],
  strategies: [{ id: "s", title: "早寝は正義", kind: "lesson", createdAt: "2026-01-01T00:00:00Z" }],
  counterItems: [{ id: "k", title: "筋トレ" }],
  counterLogs: [{ id: 1, itemId: "k", date: "2026-01-01" }, { id: 2, itemId: "k", date: "2026-01-02" }],
  growthLogs: [{ id: "g", childId: "c1", date: "2026-01-01", title: "歩いた" }],
  familyMembers: [{ id: "c1", name: "長女" }],
  favorites: [{ id: "f", title: "ONE PIECE", genreId: "manga", feeling: "like", level: 3, points: ["仲間"] }],
  truthFields: [{ id: "work", label: "仕事", color: "#fff" }],
  favoriteGenres: [{ id: "manga", label: "漫画", icon: "📚" }],
};

test("写した件数がサーバーの件数と一致し、書き出すと元と同じ中身になる", async () => {
  const { store } = storeWithFake();
  const parsed = parseBackup("me", sample);
  await store.replaceAll(parsed);
  const counts = await store.countOnServer();
  assert.equal(counts.lifeLogs, 2);
  assert.equal(counts.counterLogs, 2);
  assert.equal(counts.favorites, 1);
  assert.deepEqual([...counts.settings].sort(), ["favoriteGenres", "profile", "truthFields"]);

  const out = await store.exportAllData("me");
  assert.equal(out.lifeLog.length, 2);
  assert.equal(out.lifeLog[0].title, "引っ越し"); // 新しい順
  assert.equal(out.bucketList[0].checklist[0].isDone, true);
  assert.equal(out.profile?.name, "つよし");
  assert.equal(out.favorites?.[0].points[0], "仲間");
  assert.equal(out.favoriteGenres?.[0].icon, "📚");
  // もう一度写しても重複しない（置き換え）
  await store.replaceAll(parseBackup("me", out));
  const again = await store.countOnServer();
  for (const [name] of CLOUD_COLLECTIONS) assert.equal(again[name], counts[name], name);
});

test("追加・編集・削除がクラウド版でも動く", async () => {
  const { store } = storeWithFake();
  const added = await store.addFavorite("me", { genreId: "anime", feeling: "dislike", title: "X", level: 1, points: [] });
  await store.updateFavorite("me", added.id, { ...added, title: "Y" });
  assert.equal((await store.getFavorites("me"))[0].title, "Y");
  await store.deleteFavorite("me", added.id);
  assert.equal((await store.getFavorites("me")).length, 0);
  await store.saveFavoriteGenres([{ id: "g", label: "ゲーム", icon: "🎮" }]);
  assert.equal((await store.getFavoriteGenres())[0].label, "ゲーム");
});
