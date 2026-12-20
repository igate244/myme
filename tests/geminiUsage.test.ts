import { test } from "node:test";
import assert from "node:assert/strict";
import { askGemini, trackUsage } from "../src/infrastructure/gemini.ts";

test("trackUsage: Gemini が返したトークン数から実際の費用を出し、考えた部分は答えに入れない", async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        modelVersion: "gemini-3.5-flash",
        candidates: [{ content: { parts: [{ text: "考え中", thought: true }, { text: "答え" }] } }],
        usageMetadata: { promptTokenCount: 100000, candidatesTokenCount: 1000, thoughtsTokenCount: 1000 },
      }),
      { status: 200 },
    )) as typeof fetch;
  try {
    const { result, usage } = await trackUsage(() => askGemini("k", [{ text: "q" }]));
    assert.equal(result, "答え");
    assert.equal(usage.input, 100000);
    assert.equal(usage.output, 2000);
    // (100000×1.5 + 2000×9) / 100万 × 155 ≒ 26円
    assert.ok(Math.abs(usage.yen - 26.04) < 0.01);
  } finally {
    globalThis.fetch = orig;
  }
});
