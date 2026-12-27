import assert from "node:assert/strict";
import { test } from "node:test";
import { areaPath, smoothPath } from "../src/domain/curve.ts";

const ys = (d: string): number[] => (d.match(/-?[\d.]+/g) ?? []).map(Number).filter((_, i) => i % 2 === 1);

test("なめらかな線：点を必ず通り、記録より上にも下にもはみ出さない", () => {
  const pts = [[0, 40], [10, 5], [20, 5], [30, 60], [40, 58], [50, 0]] as const;
  const d = smoothPath([...pts]);
  for (const [x, y] of pts) assert.ok(d.includes(`${x} ${y}`), `${x},${y} を通らない`);
  assert.ok(Math.min(...ys(d)) >= 0 && Math.max(...ys(d)) <= 60, d);
  assert.match(d, /C13.33 5 16.67 5 20 5/); // 同じ値がつづく所は平ら
});

test("点が1つ以下なら線は無い。下の塗りは、線の両はしから下まで", () => {
  assert.deepEqual([smoothPath([]), smoothPath([[1, 2]]), areaPath([[1, 2]], 9)], ["", "", ""]);
  assert.match(areaPath([[0, 1], [10, 2]], 50), /L10 50L0 50Z$/);
});
