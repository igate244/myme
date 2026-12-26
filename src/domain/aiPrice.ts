// src/domain/aiPrice.ts — Gemini の料金（100万トークンあたりドル。考える分は出力に入る）。2026-12-26 に公式の料金ページで確かめた
//   https://ai.google.dev/gemini-api/docs/pricing（有料枠・標準）。Gemini 4 の Argon・Hydrogen だけは料金ページで見つからず、ほかのサイトの表から（未確認）
//   * Flash（3.6・3.8）は 2026-12-31 まで半額、2027-01-01 から元の値段
//   * cached は「前と同じ書き出し」に自動で当たった分（暗黙のキャッシュ）。当たる保証は無いので、目安には入れない
//   * 「latest」の名前だと中身が分からないので、返ってきたモデル名で引く。目安には前に返ってきた名前を使う（gemini.ts が端末に控える）

export interface AiPrice {
  input: number;
  output: number;
  cached: number;
}
export type AiFamily = "flash" | "lite" | "pro";

const p = (input: number, output: number, cached = input / 10): AiPrice => ({ input, output, cached });
const FLASH = p(1.5, 7.5);
const FLASH_HALF = p(0.75, 3.75);
const HALF_UNTIL = "2026-12-31";

/** promptTokens は、長い質問で値段が上がるモデル（Pro）のため */
export const priceOf = (model: string, today: string, promptTokens = 0): AiPrice => {
  if (/2\.5-flash-lite/.test(model)) return p(0.1, 0.4);
  if (/3\.1-flash-lite/.test(model)) return p(0.25, 1.5);
  if (/flash-lite/.test(model)) return p(0.3, 2.5);
  if (/2\.5-pro/.test(model)) return promptTokens > 200_000 ? p(2.5, 15) : p(1.25, 10);
  if (/3(\.1)?-pro/.test(model)) return promptTokens > 200_000 ? p(4, 18) : p(2, 12);
  if (/gemini-4-neon/.test(model)) return p(3, 15, 0.15);
  if (/gemini-4-hydrogen/.test(model)) return p(1.5, 7.5, 0.075);
  if (/2\.5-flash/.test(model)) return p(0.3, 2.5);
  if (/flash/.test(model)) return today <= HALF_UNTIL ? FLASH_HALF : FLASH;
  return p(4, 20, 0.2); // Gemini 4（Carbon など）と、知らないモデルは高いほうで見ておく
};

/** まだ1回も使っていないときに、目安に使うモデル */
export const USUAL_MODEL: Record<AiFamily, string> = { flash: "gemini-3.8-flash", lite: "gemini-3.5-flash-lite", pro: "gemini-pro" };

const YEN = 155;
export interface AiTokens {
  input: number;
  output: number;
  /** input のうち、自動の割引が当たった分 */
  cached?: number;
}
export const yenOf = (model: string, t: AiTokens, today: string): number => {
  const price = priceOf(model, today, t.input);
  const cached = Math.min(t.cached ?? 0, t.input);
  return (((t.input - cached) * price.input + cached * price.cached + t.output * price.output) / 1_000_000) * YEN;
};
/** 日本語の文字数 → トークン数（だいたい） */
export const tokensOf = (chars: number): number => chars * 0.8;
