// 「用意する」を押した時、裏の「減っていたら足す」と重なっても、必ず最後まで作る（2026-12-30、押しても何も起きないことがあった）
import assert from "node:assert/strict";
import { test } from "node:test";
import { refillSlots, slotProblem } from "../src/components/kiroku/familySlots";
import { driveService } from "../src/infrastructure/GoogleDriveService";
import { growthShareQ } from "../src/store/queries";

/* eslint-disable @typescript-eslint/no-explicit-any */
const world = (folderId?: string) => {
  const s = { share: { me: "", people: [], ...(folderId ? { folderId } : {}) } as any, slots: [] as string[], checks: 0 };
  Object.defineProperty(driveService, "isSignedIn", { configurable: true, get: () => true });
  (driveService as any).familyFolder = async (known?: string) => (s.checks++, known ?? "F");
  let n = 0;
  (driveService as any).emptyFile = async () => `e${++n}`;
  const store: any = {
    backend: { kind: "cloud" },
    get: async (q: unknown) => (await new Promise((ok) => setTimeout(ok, 5)), q === growthShareQ ? s.share : s.slots.length),
    changeGrowthShare: async (f: any) => void (s.share = f(s.share)),
    addWorkSlot: async (id: string) => void s.slots.push(id),
  };
  return { s, store };
};

test("だれも足していない時、裏の分は何も作らない。押した分は、裏の分と重なっても120個作る", async () => {
  const { s, store } = world();
  await refillSlots(store);
  assert.equal(s.slots.length, 0);
  const quiet = refillSlots(store);
  await refillSlots(store, () => undefined);
  await quiet;
  assert.equal(s.slots.length, 120);
  assert.equal(s.share.folderId, "F");
});

test("用意が済んでいても、押したら許可を確かめ直す。空のファイルは増やしすぎない", async () => {
  const { s, store } = world("F");
  s.slots.push(...Array.from({ length: 118 }, (_, i) => `x${i}`));
  await refillSlots(store);
  assert.equal(s.checks, 0);
  await refillSlots(store, () => undefined);
  assert.equal(s.checks, 1);
  assert.equal(s.slots.length, 120);
});

test("ドライブにつながっていない時に押したら、黙って終わらない", async () => {
  const { store } = world();
  Object.defineProperty(driveService, "isSignedIn", { configurable: true, get: () => false });
  await refillSlots(store);
  const e = await refillSlots(store, () => undefined).then(() => null, (x: unknown) => x);
  assert.match(slotProblem(e), /つながらなかった/);
  assert.match(slotProblem(new Error('Drive API エラー (403): { "errors": [ { "reason": "sharingRateLimitExceeded" } ] }')), /sharingRateLimitExceeded/);
});
