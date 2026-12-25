import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_ZOOM, doubleTap, fitSize, pageStep, panLimit, rubber, settle, zoomAt, MAX_ZOOM } from "../src/domain/photoZoom.ts";

const screen = { w: 400, h: 800 };
test("写真の拡大：収まる大きさと動かせる幅", () => {
  const fit = fitSize({ w: 4000, h: 3000 }, screen);
  assert.deepEqual(fit, { w: 400, h: 300 });
  assert.deepEqual(fitSize({ w: 0, h: 0 }, screen), screen);
  assert.deepEqual(panLimit(1, fit, screen), { w: 0, h: 0 });
  assert.deepEqual(panLimit(4, fit, screen), { w: 600, h: 200 });
});
test("写真の拡大：押した所が動かない・端の外は見せない・もう一度で戻る", () => {
  const at = { x: 100, y: -50 };
  const z = zoomAt(NO_ZOOM, 3, at);
  // 押した所にあった点（写真の中の at）は、拡大しても同じ所に見える
  assert.deepEqual({ x: at.x * z.s + z.x, y: at.y * z.s + z.y }, at);
  const fit = fitSize({ w: 4000, h: 3000 }, screen);
  const d = doubleTap(NO_ZOOM, { x: 190, y: 140 }, fit, screen);
  const lim = panLimit(d.s, fit, screen);
  assert.ok(d.s >= 2.5 && Math.abs(d.x) <= lim.w && Math.abs(d.y) <= lim.h);
  assert.deepEqual(doubleTap(d, at, fit, screen), NO_ZOOM);
  assert.deepEqual(settle({ s: 0.8, x: 30, y: 10 }, fit, screen), NO_ZOOM);
  assert.equal(settle({ s: 9, x: 0, y: 0 }, fit, screen).s, MAX_ZOOM);
});
test("写真の拡大：端は重く、送りは速さか距離で決める", () => {
  assert.equal(rubber(50, 100), 50);
  assert.equal(Math.round(rubber(-200, 100)), -135);
  assert.equal(pageStep(-40, -0.6, 400), 1);
  assert.equal(pageStep(40, 0.6, 400), -1);
  assert.equal(pageStep(-160, 0, 400), 1);
  assert.equal(pageStep(-60, 0, 400), 0);
  assert.equal(pageStep(-160, 0.6, 400), 1);
});
