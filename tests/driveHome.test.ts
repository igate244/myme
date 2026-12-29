// ドライブの置き場所：前からのフォルダを「MYME」の中へ移す（id・名前・中身・共有はそのまま）
import { test } from "node:test";
import assert from "node:assert/strict";

interface F { id: string; name: string; parents: string[]; folder: boolean; mark?: boolean; trashed?: boolean; mine: boolean; perms: string[] }
const TOPS = ["MYME_Backup", "MYME 日記写真", "MYME 作品", "MYME 毎朝"];
const SA = "server@example.com";

/** にせのドライブ。MYME が作ったもの（mine）だけが見える。親を増やすことはできない */
const drive = () => {
  const files = new Map<string, F>();
  const add = (id: string, name: string, parent: string, over: Partial<F> = {}): void => void files.set(id, { id, name, parents: [parent], folder: true, mine: true, perms: ["me"], ...over });
  TOPS.forEach((n, i) => add(`t${i}`, n, "top"));
  add("old-photos", "過去写真", "t1");
  add("other", "MYME", "pc-sync", { mine: false }); // 本人が別に作った、同じ名前のフォルダ
  add("backup", "MYME_毎朝バックアップ.json", "t3", { folder: false, perms: ["me", SA] });
  add("todo", "MYME_ToDo.txt", "t3", { folder: false, perms: ["me", SA] });
  const log: string[] = [];
  let failAt = 0;
  let n = 0;
  const json = (v: unknown, status = 200): Response => new Response(JSON.stringify(v), { status });
  const fetch = async (raw: string, init: RequestInit = {}): Promise<Response> => {
    const u = new URL(raw);
    const m = init.method ?? "GET";
    const [, id, sub] = /\/files(?:\/([^/]+))?(?:\/(\w+))?$/.exec(u.pathname)!;
    if (m !== "GET") {
      log.push(`${m} ${id ?? ""}${sub ? `/${sub}` : ""}`);
      if (failAt > 0 && --failAt === 0) return json({ error: "x" }, 500);
    }
    if (!id && m === "GET") {
      const q = u.searchParams.get("q")!;
      const names = [...q.matchAll(/name='([^']+)'/g)].map((x) => x[1]);
      return json({ files: [...files.values()].filter((f) => f.mine && !f.trashed && f.folder && (q.includes("mymeHome") ? f.mark : names.includes(f.name))).map(({ id, name, parents }) => ({ id, name, parents })) });
    }
    if (!id) {
      const b = JSON.parse(String(init.body)) as { name: string; parents?: string[]; appProperties?: { mymeHome?: string } };
      add(`new${++n}`, b.name, b.parents?.[0] ?? "top", { mark: b.appProperties?.mymeHome === "1" });
      return json({ id: `new${n}` });
    }
    const f = files.get(id);
    if (!f?.mine) return json({ error: "notFound" }, 404);
    if (sub === "permissions") {
      if (m === "POST") f.perms.push((JSON.parse(String(init.body)) as { emailAddress: string }).emailAddress);
      return json({ permissions: f.perms.map((emailAddress) => ({ emailAddress, role: emailAddress === "me" ? "owner" : "writer" })) });
    }
    if (m === "PATCH") {
      const [to, from] = [u.searchParams.get("addParents")!, u.searchParams.get("removeParents")!];
      if (!f.parents.includes(from) && !(from === "root" && f.parents[0] === "top")) return json({ error: "Increasing the number of parents is not allowed" }, 403);
      f.parents = [to];
    }
    return json({ id: f.id, parents: f.parents, trashed: f.trashed ?? false });
  };
  return { files, add, log, fetch, fail: (k: number) => void (failAt = k) };
};

const kept = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
const { GoogleDriveService } = await import("../src/infrastructure/GoogleDriveService.ts");
const open = (d: ReturnType<typeof drive>, fresh = true): InstanceType<typeof GoogleDriveService> => {
  if (fresh) kept.clear();
  kept.set("myme.driveToken", JSON.stringify({ accessToken: "t", expiresAt: Date.now() + 3e6 }));
  globalThis.fetch = d.fetch as typeof fetch;
  return new GoogleDriveService();
};
const shared = { ids: ["backup", "todo"], account: SA };
const homes = (d: ReturnType<typeof drive>): F[] => [...d.files.values()].filter((f) => f.mark);

test("一番上の4つを「MYME」の中へ。id・名前・中・共有は変わらず、別の「MYME」には触らない", async () => {
  const d = drive();
  const before = structuredClone([...d.files.values()]);
  const s = open(d);
  await s.tidyFolders(shared);
  assert.equal(homes(d).length, 1);
  const [home] = homes(d);
  assert.deepEqual([home.name, home.parents], ["MYME", ["top"]]);
  for (const f of before) assert.deepEqual(d.files.get(f.id), TOPS.includes(f.name) ? { ...f, parents: [home.id] } : f, f.name);
  assert.equal(d.log.some((x) => x.startsWith("DELETE") || x.includes("permissions")), false);
  // 2回目は何もしない。ほかの端末（控えが無い）から動いても同じ
  const n = d.log.length;
  await s.tidyFolders(shared);
  await open(d).tidyFolders(shared);
  assert.equal(d.log.length, n);
  assert.equal(homes(d).length, 1);
});

test("途中で失敗しても続きから。同時に2つ動いても「MYME」は1つ", async () => {
  const d = drive();
  const s = open(d);
  d.fail(3); // 「MYME」を作って、1つ移して、2つ目で失敗
  await assert.rejects(s.tidyFolders(shared));
  assert.equal(TOPS.filter((_, i) => d.files.get(`t${i}`)!.parents[0] === "top").length, 3);
  await open(d, false).tidyFolders(shared);
  assert.equal(homes(d).length, 1);
  for (let i = 0; i < 4; i++) assert.deepEqual(d.files.get(`t${i}`)!.parents, [homes(d)[0].id]);
  const e = drive();
  const t = open(e);
  await Promise.all([t.tidyFolders(shared), t.tidyFolders(null), t.uploadPhoto(new Blob(["x"]), "a.jpg", "works").catch(() => undefined)]);
  assert.equal(homes(e).length, 1);
});

test("サーバーへの共有が外れていたら付け直す。本人が別の所へ動かしたフォルダはそのまま", async () => {
  const d = drive();
  d.files.get("todo")!.perms = ["me"];
  d.files.get("t0")!.parents = ["old-photos"];
  await open(d).tidyFolders(shared);
  assert.deepEqual(d.files.get("todo")!.perms, ["me", SA]);
  assert.deepEqual(d.files.get("backup")!.perms, ["me", SA]);
  assert.deepEqual(d.files.get("t0")!.parents, ["old-photos"]);
  d.files.get("t1")!.parents = ["top"]; // 移したあとに本人が戻したら、もう動かさない
  await open(d, false).tidyFolders(shared);
  assert.deepEqual(d.files.get("t1")!.parents, ["top"]);
});

test("これから作るフォルダも「MYME」の中。前からあれば、それをそのまま使う", async () => {
  const d = drive();
  for (const id of ["t0", "t1", "t2", "t3"]) d.files.delete(id);
  const s = open(d);
  await s.listPhotoFiles("x").catch(() => undefined);
  const made = [...d.files.values()].find((f) => f.name === "MYME 日記写真")!;
  assert.deepEqual(made.parents, [homes(d)[0].id]);
  const e = drive();
  await open(e).listPhotoFiles("x").catch(() => undefined);
  assert.equal(e.log.length, 0);
});
