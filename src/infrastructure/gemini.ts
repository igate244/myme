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

class ModelMissing extends Error {}

const callModel = async (model: string, key: string, parts: GeminiPart[], opts: GeminiOpts): Promise<string> => {
  const body: Record<string, unknown> = { contents: [{ role: "user", parts }] };
  if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
  if (opts.json) body.generationConfig = { responseMimeType: "application/json" };
  let res: Response;
  try {
    res = await fetch(endpoint(model), { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body) });
  } catch {
    throw new GeminiError("Geminiにつながらなかった。電波のあるところでもう一度試してね");
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("Gemini", model, res.status, detail.slice(0, 300));
    if (res.status === 404 || (res.status === 400 && /model|not found|not supported/i.test(detail) && !/API key/i.test(detail))) throw new ModelMissing(model);
    if (res.status === 400 && /API key/i.test(detail)) throw new GeminiError("APIキーが正しくないみたい。設定で貼り直してね");
    if (res.status === 403) throw new GeminiError("このAPIキーでは使えなかった。AI Studioでキーと支払いの設定を確かめてね");
    if (res.status === 429) throw new GeminiError("Geminiの使える量を超えた。少し待つか、AI Studioで支払いの設定を確かめてね");
    throw new GeminiError(`Geminiがうまく答えなかった（${res.status}）`);
  }
  const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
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
