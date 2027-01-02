import assert from "node:assert/strict";
import { test } from "node:test";
import { fitSize, zoomAt } from "../src/domain/photoZoom";
import { zoomOf } from "../src/components/hibi/photoHandoff";

test("つまんで開いた時、写真は今見えている所から続く", () => {
  const screen = { w: 400, h: 800 };
  const box = { x: 100, y: 60, w: 200, h: 300 }; // 縦長の写真が、上のほうに小さく出ている
  const z = zoomOf(box, fitSize(box, screen).w, screen);
  assert.deepEqual(z, { s: 0.5, x: 0, y: -190 });
  // 等倍より小さい所からでも、つまんだ分だけ広がる（急に大きくならない）
  assert.equal(zoomAt(z, 0.55, { x: 0, y: -190 }, z.s).s, 0.55);
  assert.equal(zoomAt({ s: 1, x: 0, y: 0 }, 0.1, { x: 0, y: 0 }).s, 0.7);
});
