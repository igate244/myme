import { test } from "node:test";
import assert from "node:assert/strict";
import { staleBackups } from "../src/domain/backupRetention.ts";

const H = 60 * 60 * 1000;
const now = new Date(2026, 11, 22, 12, 0, 0).getTime();
const mk = (hoursAgo: number, label = "Auto") => ({ id: `${label}${hoursAgo}`, name: `MYME_${label}Backup.json`, createdTime: new Date(now - hoursAgo * H).toISOString() });

test("直近24時間は全部残す", () => {
  const files = [mk(0), mk(6), mk(12), mk(18)];
  assert.deepEqual(staleBackups(files, now), []);
});

test("7日以内は1日1つ、それより前は月1つ", () => {
  const files: ReturnType<typeof mk>[] = [];
  for (let h = 0; h < 24 * 90; h += 6) files.push(mk(h));
  const stale = new Set(staleBackups(files, now).map((f) => f.id));
  const kept = files.filter((f) => !stale.has(f.id));
  // 24時間分(4) + 2〜7日目の日ごと + 月ごと(9月〜12月あたり) で 20 個前後
  assert.ok(kept.length >= 12 && kept.length <= 20, String(kept.length));
  const months = new Set(kept.filter((f) => now - new Date(f.createdTime).getTime() > 7 * 24 * H).map((f) => new Date(f.createdTime).getMonth()));
  assert.ok(months.size >= 3);
});

test("手動の分は古くても残す", () => {
  const files = [mk(0), mk(24 * 40, "Manual"), mk(24 * 40 + 6)];
  const stale = staleBackups(files, now).map((f) => f.id);
  assert.ok(!stale.includes("Manual960"));
});
