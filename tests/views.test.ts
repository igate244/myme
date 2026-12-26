import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRoute, routeToHash } from "../src/views.ts";

test("アドレスと画面：新しい形・古い形・知らない形", () => {
  assert.deepEqual(parseRoute("#/jibun/quotes"), { view: "jibun", tab: "quotes" });
  assert.deepEqual(parseRoute("#/jibun"), { view: "jibun" });
  assert.deepEqual(parseRoute("#/jibun/nope"), { view: "jibun" });
  assert.deepEqual(parseRoute("#/strategy"), { view: "jibun", tab: "strategy" });
  assert.deepEqual(parseRoute("#/growth"), { view: "timeline" });
  assert.deepEqual(parseRoute("#/kiroku"), { view: "timeline" });
  assert.deepEqual(parseRoute("#/timeline"), { view: "timeline" });
  assert.deepEqual(parseRoute("#/hibi"), { view: "hibi" });
  assert.deepEqual(parseRoute("#/money"), { view: "money" });
  assert.deepEqual(parseRoute("#/todo"), { view: "todo" });
  assert.equal(routeToHash({ view: "todo" }), "#/todo");
  assert.equal(routeToHash({ view: "home" }), "");
  assert.deepEqual(parseRoute(""), { view: "home" });
  assert.deepEqual(parseRoute("#/nope"), { view: "home" });
  assert.equal(routeToHash({ view: "korekara", tab: "legacy" }), "#/korekara/legacy");
  assert.equal(routeToHash({ view: "korekara" }), "#/korekara");
});
