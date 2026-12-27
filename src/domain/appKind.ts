// src/domain/appKind.ts — スマホのアプリを「むだ」「数えない」「まだ分からない」に分ける
//
// 2026-12-27 本人「単にスマホがダメなのではなく、無駄なスマホ操作がだめ」。目標（dayGoals）・ホームの輪・コンディションのスマホの点は、「むだ」の時間だけを使う。
// 本人が選んだ分け方（設定 phoneSkip）がいつも勝つ。選んでいないアプリは、下の一覧の名前とぴったり同じ時だけ自動で分ける（「X」のような短い名前を取り違えないように、部分一致はしない）。
// どちらにも無いアプリは「まだ分からない」＝数えずに、からだで「どっち？」と出す。ブラウザの中で何を見たかは分からないので、ブラウザは全部「むだ」。
import type { PhoneDay } from "./phone";

export type AppKind = "waste" | "fine";
/** 本人が選んだ分け方。apps＝数えない（前の「数えないアプリ」の設定をそのまま引き継ぐ）、waste＝むだ */
export type PhoneSkip = { apps: string[]; waste: string[] };
export const NO_SKIP: PhoneSkip = { apps: [], waste: [] };

const names = (raw: unknown): string[] => (Array.isArray(raw) ? [...new Set(raw.filter((a): a is string => typeof a === "string" && a.trim() !== ""))] : []);
export const normalizePhoneSkip = (raw: unknown): PhoneSkip => {
  const r = raw as { apps?: unknown; waste?: unknown } | null | undefined;
  const apps = names(r?.apps);
  const waste = names(r?.waste).filter((a) => !apps.includes(a));
  return apps.length + waste.length === 0 ? NO_SKIP : { apps, waste };
};
export const setKind = (cur: PhoneSkip, app: string, kind: AppKind): PhoneSkip => ({
  apps: kind === "fine" ? [...cur.apps.filter((a) => a !== app), app] : cur.apps.filter((a) => a !== app),
  waste: kind === "waste" ? [...cur.waste.filter((a) => a !== app), app] : cur.waste.filter((a) => a !== app),
});

/** くらべる形：全角半角・大文字小文字・空白のちがいと、頭の「Google」をそろえる */
const key = (name: string): string => {
  const s = name.normalize("NFKC").toLowerCase().replace(/[\s・:_-]/g, "");
  return s.length > 6 && s.startsWith("google") ? s.slice(6) : s;
};
const list = (text: string): string[] => text.split("、").map(key);
const AUTO = new Map<string, AppKind>([
  // 動画・SNS
  ...list("YouTube、YouTube Shorts、X、Twitter、Threads、Instagram、TikTok、TikTok Lite、Facebook、Snapchat、Pinterest、Reddit、Bluesky、mixi2、Netflix、Prime Video、Amazon Prime Video、Hulu、Disney+、ディズニープラス、TVer、ABEMA、U-NEXT、DMM TV、FOD、Lemino、DAZN、ニコニコ、ニコニコ動画、Twitch、ツイキャス、5ちゃんねる").map((n) => [n, "waste"] as const),
  // ブラウザ
  ...list("Chrome、Google Chrome、Firefox、Edge、Microsoft Edge、Brave、Opera、Vivaldi、DuckDuckGo、Safari、Samsung Internet、Mi ブラウザ、ブラウザ、インターネット、Yahoo! JAPAN、Yahoo!ブラウザー").map((n) => [n, "waste"] as const),
  // AI・開発
  ...list("Claude、Claude Duet、ChatGPT、Gemini、Google Gemini、Copilot、Microsoft Copilot、Perplexity、NotebookLM、Grok、DeepSeek、GitHub、GitHub Mobile、Termux、MYME、MYME 中継").map((n) => [n, "fine"] as const),
  // カメラ・聞く本・ファイル・日常の用事
  ...list("カメラ、Camera、Pixel カメラ、Audible、オーディブル、ドライブ、Drive、OneDrive、Dropbox、Files、Files by Google、ファイル、ファイルマネージャー、フォト、Photos、ギャラリー、アルバム、ドキュメント、Docs、スプレッドシート、Sheets、スライド、Slides、Keep、Keep メモ、メモ、Notion、カレンダー、Calendar、ToDo リスト、Microsoft To Do、Tasks、時計、Clock、電卓、Calculator、電話、Phone、メッセージ、Messages、連絡先、Contacts、設定、Settings、Gmail、メール、Outlook、マップ、Maps、Yahoo!マップ、Yahoo!乗換案内、天気、Yahoo!天気、翻訳、Translate、PayPay、楽天ペイ、d払い、au PAY、ウォレット、Wallet、マネーフォワード ME、マイナポータル、ヘルスコネクト、Mi Fitness").map((n) => [n, "fine"] as const),
]);

/** そのアプリの分け方。まだ分からなければ null */
export const kindOf = (app: string, skip: PhoneSkip): AppKind | null => (skip.apps.includes(app) ? "fine" : skip.waste.includes(app) ? "waste" : (AUTO.get(key(app)) ?? null));

/** 1日の時間の分け方（分）。rest＝名前の届かない分（スマホの部品と、長い順で11個目から） */
export type PhoneSplit = { waste: number; fine: number; unknown: number; rest: number };
export const splitPhone = (p: PhoneDay | undefined, skip: PhoneSkip): PhoneSplit | null => {
  // 合計はあるのにアプリの名前が1つも無い日は、分けられない
  if (p?.totalMin == null || (p.apps.length === 0 && p.totalMin >= 10)) return null;
  const sum = (k: AppKind | null): number => p.apps.filter((a) => kindOf(a.name, skip) === k).reduce((n, a) => n + a.min, 0);
  const [waste, fine, unknown] = [sum("waste"), sum("fine"), sum(null)];
  return { waste, fine, unknown, rest: Math.max(0, p.totalMin - waste - fine - unknown) };
};
/** 目標とくらべる分：「むだ」の時間 */
export const wasteMin = (p: PhoneDay | undefined, skip: PhoneSkip): number | null => splitPhone(p, skip)?.waste ?? null;

/** 分け方を選べるアプリ：届いている日に出てくるもの（合計の長い順）。もう選んであるものは、最近使っていなくても出す */
export const appChoices = (phone: Record<string, PhoneDay>, skip: PhoneSkip, max = 30): string[] => {
  const sum = new Map<string, number>();
  for (const p of Object.values(phone)) for (const a of p.apps) sum.set(a.name, (sum.get(a.name) ?? 0) + a.min);
  const used = [...sum.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  return [...used.slice(0, max), ...[...skip.waste, ...skip.apps].filter((n) => !used.slice(0, max).includes(n))];
};
