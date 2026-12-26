// スマホのアイコンの長押しと、ホーム画面のウィジェットからの入口（?new=…）
import { test } from "node:test";
import assert from "node:assert/strict";

const open = async (search: string) => {
  const replaced: string[] = [];
  const window = { location: { search, pathname: "/", hash: "#/hibi" }, history: { state: null, replaceState: (_s: unknown, _t: string, url: string) => replaced.push(url) } };
  (globalThis as { window?: unknown }).window = window;
  try {
    return { nav: await import(`../src/navigation.ts?${search}`), replaced };
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
};

test("日記・話す・写真・ToDo の入口：1回だけ受け取って、アドレスから消える", async () => {
  for (const key of ["diary", "voice", "photo", "todo"] as const) {
    const { nav, replaced } = await open(`?new=${key}`);
    assert.deepEqual(replaced, ["/#/hibi"]);
    assert.equal(nav.takeNewIntent(key), true, key);
    assert.equal(nav.takeNewIntent(key), false);
  }
});

test("知らない入口は、何も開かない", async () => {
  const { nav, replaced } = await open("?new=letter");
  assert.deepEqual(replaced, []);
  assert.equal(nav.takeNewIntent("letter"), false);
});
