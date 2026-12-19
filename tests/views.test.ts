import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRoute, routeToHash } from "../src/views.ts";

test("アドレスと画面：新しい形・古い形・知らない形", () => {
  assert.deepEqual(parseRoute("#/jibun/quotes"), { view: "jibun", tab: "quotes" });
  assert.deepEqual(parseRoute("#/jibun"), { view: "jibun", tab: "favorites" });
  assert.deepEqual(parseRoute("#/strategy"), { view: "jibun", tab: "strategy" });
  assert.deepEqual(parseRoute("#/growth"), { view: "kiroku" });
  assert.deepEqual(parseRoute(""), { view: "home" });
  assert.deepEqual(parseRoute("#/nope"), { view: "home" });
  assert.equal(routeToHash({ view: "korekara", tab: "legacy" }), "#/korekara/legacy");
});
