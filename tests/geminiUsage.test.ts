import { test } from "node:test";
import assert from "node:assert/strict";
import { priceOf, yenOf } from "../src/domain/aiPrice.ts";
import { askGemini, trackUsage } from "../src/infrastructure/gemini.ts";

test("trackUsage: Gemini が返したトークン数から実際の費用を出し、考えた部分は答えに入れない", async () => {
  const orig = globalThis.fetch;
  let sent: Record<string, unknown> = {};
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent = JSON.parse(String(init.body)) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        modelVersion: "gemini-3.1-pro-preview",
        candidates: [{ content: { parts: [{ text: "考え中", thought: true }, { text: "答え" }] } }],
        usageMetadata: { promptTokenCount: 100000, candidatesTokenCount: 1000, thoughtsTokenCount: 1000, cachedContentTokenCount: 40000 },
      }),
      { status: 200 },
    );
  }) as typeof fetch;
  try {
    const { result, usage } = await trackUsage(() => askGemini("k", [{ text: "q" }]));
    assert.equal(result, "答え");
    assert.equal(sent.store, false); // Google 側に控えを残さない
    assert.equal(usage.input, 100000);
    assert.equal(usage.output, 2000);
    assert.equal(usage.cached, 40000);
    // (60000×2 + 割引 40000×0.2 + 2000×12) / 100万 × 155 ≒ 23.56円
    assert.ok(Math.abs(usage.yen - 23.56) < 0.01, String(usage.yen));
  } finally {
    globalThis.fetch = orig;
  }
});

test("料金：Flash は年内だけ半額、Pro は長い質問で上がる、知らないモデルは高いほうで見る", () => {
  assert.equal(priceOf("gemini-3.8-flash", "2026-12-31").input, 0.75);
  assert.equal(priceOf("gemini-3.8-flash", "2027-01-01").output, 7.5);
  assert.equal(priceOf("gemini-3.5-flash-lite", "2026-12-26").output, 2.5);
  assert.equal(priceOf("gemini-3.1-pro-preview", "2026-12-26", 250_000).input, 4);
  assert.equal(priceOf("gemini-9-new", "2026-12-26").input, 4);
  assert.ok(yenOf("gemini-3.8-flash", { input: 1000, output: 0, cached: 1000 }, "2026-12-26") < yenOf("gemini-3.8-flash", { input: 1000, output: 0 }, "2026-12-26"));
});
