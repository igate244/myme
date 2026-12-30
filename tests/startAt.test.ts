// 新しく開いた時は、必ずホームから
import { test } from "node:test";
import assert from "node:assert/strict";
import { FRESH_MS, keepsPlace } from "../src/startAt.ts";

test("続きから出すのは、頼まれた入口と、離れてから30分より短い時だけ", () => {
  const now = 1_800_000_000_000;
  assert.equal(keepsPlace({ asked: false, leftAt: 0, now }), false); // 閉じて開き直した
  assert.equal(keepsPlace({ asked: true, leftAt: 0, now }), true); // アイコンの長押し・ウィジェット
  assert.equal(keepsPlace({ asked: false, leftAt: now - 60_000, now }), true); // 端末が落とした・読み直した
  assert.equal(keepsPlace({ asked: false, leftAt: now - FRESH_MS, now }), false);
  assert.equal(keepsPlace({ asked: false, leftAt: now + 5000, now }), false); // 時計がずれた
});
