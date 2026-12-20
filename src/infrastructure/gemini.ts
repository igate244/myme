// src/infrastructure/gemini.ts — Gemini（Google の AI）を呼ぶ（2026-12-20、有料枠で使う。本人の決定）
//
// APIキーは本人が Google AI Studio で作って設定に貼る。キーは本人のクラウド（settings/geminiKey）にだけ置き、コードには入れない。
// 使うところ：声で日記（音声→日記の文章）、日記に聞く、日記から「やること」候補。
// モデルは「gemini-flash-latest」（Google が最新の Flash に向けてくれる呼び名。名前が古くならない）。

const MODEL = "gemini-flash-latest";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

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
export const askGemini = async (key: string, parts: GeminiPart[], opts: { system?: string; json?: boolean } = {}): Promise<string> => {
  if (!key) throw new GeminiError("GeminiのAPIキーが設定されていません。設定から貼ってね");
  const body: Record<string, unknown> = { contents: [{ role: "user", parts }] };
  if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
  if (opts.json) body.generationConfig = { responseMimeType: "application/json" };
  let res: Response;
  try {
    res = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body) });
  } catch {
    throw new GeminiError("Geminiにつながらなかった。電波のあるところでもう一度試してね");
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("Gemini", res.status, detail.slice(0, 300));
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
