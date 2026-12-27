import assert from "node:assert/strict";
import test from "node:test";
import { ringParts } from "../src/domain/scoreRing";

const items = (got: (number | null)[]) => (["time", "bed", "wake", "heart"] as const).map((key, i) => ({ key, max: [40, 25, 20, 15][i], got: got[i] }));

test("輪：区切りの長さは配点、塗るのは取れた点の割合", () => {
  const p = ringParts(items([40, 0, 10, 15]));
  assert.deepEqual(p.map((x) => [x.from, x.to]), [[2, 142], [146, 232], [236, 304], [308, 358]]);
  assert.deepEqual(p.map((x) => x.filled), [142, 146, 270, 358]);
});

test("輪：測れていない項目は、0点とは別にする", () => {
  const p = ringParts(items([32, null, 20, null]));
  assert.deepEqual(p.map((x) => x.filled === null), [false, true, false, true]);
  assert.equal(p[1].to - p[1].from, 86);
});
