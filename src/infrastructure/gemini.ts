// src/infrastructure/gemini.ts — Gemini（Google の AI）を呼ぶ（2026-12-20、有料枠で使う。本人の決定）
//
// APIキーは本人が Google AI Studio で作って設定に貼る。キーは本人のクラウド（settings/geminiKey）にだけ置き、コードには入れない。
// 使うところ：声で日記（音声→日記の文章）、日記に聞く、日記から「やること」候補、日記の要約（索引）、じぶん。
// モデルは「gemini-flash-latest」（Google が最新の Flash に向けてくれる呼び名。名前が古くならない）。

const MODEL = "gemini-flash-latest";
// 軽いモデル（日記の要約づくり・要約から日を選ぶ。安い）。呼び名がない環境に備えて順に試し、使えたものを覚える（2026-12-20 夜）
const LITE_MODELS = ["gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];
let liteModel: string | null = null;
// 上位モデル（自分に聞くの熟考モード。考える時間をとって深く答える）。同じく順に試す
const PRO_MODELS = ["gemini-pro-latest", "gemini-3.1-pro-preview", "gemini-2.5-pro"];
let proModel: string | null = null;
const endpoint = (model: string): string => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

export type GeminiOpts = {
  system?: string;
  json?: boolean;
  /** "lite" で軽いモデル。liteOnly なら軽いモデルが使えないとき普通のモデルに切りかえずにエラー（まとめて作るときの費用が膨らまないように） */
  model?: "lite" | "pro";
  liteOnly?: boolean;
};

export class GeminiError extends Error {}

/* ------------------------------------------------- 実際に使った量と費用（2026-12-20 夜） */
// Gemini が返すトークン数（usageMetadata）から費用を出す。料金は公式の料金ページ（有料枠、20万トークン以下）より、1ドル155円で計算
export interface Usage {
  input: number;
  output: number;
  yen: number;
}
const PRICE: Array<{ match: RegExp; input: number; output: number }> = [
  { match: /2\.5-flash-lite/, input: 0.1, output: 0.4 },
  { match: /flash-lite/, input: 0.25, output: 1.5 },
  { match: /2\.5-pro/, input: 1.25, output: 10 },
  { match: /pro/, input: 2, output: 12 },
  { match: /2\.5-flash/, input: 0.3, output: 2.5 },
  { match: /flash/, input: 1.5, output: 9 },
];
const YEN = 155;
const collectors: Usage[] = [];
const addUsage = (model: string, input: number, output: number): void => {
  const p = PRICE.find((x) => x.match.test(model)) ?? PRICE[PRICE.length - 1];
  const yen = ((input * p.input + output * p.output) / 1_000_000) * YEN;
  for (const c of collectors) {
    c.input += input;
    c.output += output;
    c.yen += yen;
  }
};
/** fn の間に呼んだ Gemini の、実際のトークン数と費用を数える */
export const trackUsage = async <T,>(fn: () => Promise<T>): Promise<{ result: T; usage: Usage }> => {
  const usage: Usage = { input: 0, output: 0, yen: 0 };
  collectors.push(usage);
  try {
    return { result: await fn(), usage };
  } finally {
    collectors.splice(collectors.indexOf(usage), 1);
  }
};

export type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };

export const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => reject(r.error ?? new Error("読めませんでした"));
    r.readAsDataURL(blob);
  });

/** Gemini に聞いて、答えの文章を返す。json: true なら JSON で答えさせる */
export const askGemini = async (key: string, parts: GeminiPart[], opts: GeminiOpts = {}): Promise<string> => {
  if (!key) throw new GeminiError("GeminiのAPIキーが設定されていません。設定から貼ってね");
  if (opts.model === "lite") {
    for (const m of liteModel ? [liteModel] : LITE_MODELS) {
      try {
        const text = await callModel(m, key, parts, opts);
        liteModel = m;
        return text;
      } catch (e) {
        if (!(e instanceof ModelMissing)) throw e;
      }
    }
    if (opts.liteOnly) throw new GeminiError("安い軽いモデルが使えなかった。費用が増えるので止めたよ");
  }
  if (opts.model === "pro") {
    for (const m of proModel ? [proModel] : PRO_MODELS) {
      try {
        const text = await callModel(m, key, parts, opts);
        proModel = m;
        return text;
      } catch (e) {
        if (!(e instanceof ModelMissing)) throw e;
      }
    }
  }
  return callModel(MODEL, key, parts, opts);
};

/** 返事を待つ長さ（熟考や長い録音は1〜2分かかることがある） */
const TIMEOUT_MS = 180_000;

class ModelMissing extends Error {}

const callModel = async (model: string, key: string, parts: GeminiPart[], opts: GeminiOpts): Promise<string> => {
  const body: Record<string, unknown> = { contents: [{ role: "user", parts }] };
  if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
  if (opts.json) body.generationConfig = { responseMimeType: "application/json" };
  const send = async (): Promise<Response> => {
    try {
      return await fetch(endpoint(model), { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (e) {
      if (e instanceof DOMException && e.name === "TimeoutError") throw new GeminiError("Geminiの返事が来なかった。少し待ってもう一度試してね");
      throw new GeminiError("Geminiにつながらなかった。電波のあるところでもう一度試してね");
    }
  };
  let res = await send();
  if (res.status === 500 || res.status === 503) {
    // 混んでいるだけのことが多い（答えていないので料金もかからない）。少し待って1回だけ送り直す
    await new Promise((r) => setTimeout(r, 1500));
    res = await send();
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("Gemini", model, res.status, detail.slice(0, 300));
    if (res.status === 404 || (res.status === 400 && /model|not found|not supported/i.test(detail) && !/API key/i.test(detail))) throw new ModelMissing(model);
    if (res.status === 400 && /API key/i.test(detail)) throw new GeminiError("APIキーが正しくないみたい。設定で貼り直してね");
    if (res.status === 403) throw new GeminiError("このAPIキーでは使えなかった。AI Studioでキーと支払いの設定を確かめてね");
    if (res.status === 429) throw new GeminiError("Geminiの使える量を超えた。少し待つか、AI Studioで支払いの設定を確かめてね");
    if (res.status === 500 || res.status === 503) throw new GeminiError("Geminiが混んでるみたい。少し待ってもう一度試してね");
    throw new GeminiError(`Geminiがうまく答えなかった（${res.status}）`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
    modelVersion?: string;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
  };
  const u = data.usageMetadata;
  // 「latest」の名前だと中身が分からないので、返ってきた実際のモデル名で値段を引く
  if (u) addUsage(data.modelVersion || model, u.promptTokenCount ?? 0, (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0));
  const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("").trim();
  if (!text) throw new GeminiError("Geminiの答えが空だった。もう一度試してね");
  return text;
};

/** JSON の答えを読む（```json で囲まれていても読む） */
export const parseJson = <T>(text: string): T | null => {
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "")) as T;
  } catch {
    return null;
  }
};
