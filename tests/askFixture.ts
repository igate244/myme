// AIに聞くテストで使う、全種類そろった作りものの記録。どの種類が文に出てきたか分かるように、種類ごとの目印（◯◯の印）を入れてある
import { emptyRecords, type AskRecords } from "../src/domain/askRecords.ts";
import { normalizeBodyDayPlain } from "../src/domain/body.ts";
import type { DiaryEntry } from "../src/domain/models.ts";
import { normalizePhoneDay } from "../src/domain/phone.ts";

export const TODAY = "2026-12-26";
export const entry = (id: string, date: string, text: string, x: Partial<DiaryEntry> = {}): DiaryEntry => ({ id, date, text, tags: [], source: "myme", createdAt: 0, updatedAt: 0, ...x });

export const fullRecords = (): AskRecords => {
  const r = emptyRecords(TODAY);
  r.entries = [
    entry("d1", "2026-08-13", "日記の印。家族で海へ出発。花子が大はしゃぎ", { place: "場所の印市", tags: ["タグの印"], photos: ["写真の印|小さい写真の印"] }),
    entry("d2", "2026-08-15", "海から帰ってきた。山田さんに会った"),
    entry("d3", "2026-12-20", "仕事が長引いて疲れた"),
    entry("d4", "2016-04-02", "自転車の練習をした"),
  ];
  r.idx = { d1: { d: "2026-08-13", s: "要約の印", p: ["花子"], t: "", x: "x" } };
  r.inputs = { "2026-12-20": "インプットの印" };
  r.ratings = { "2026-12-20": 1, "2026-12-21": 3, "2026-12-22": 3 };
  r.body = ["2026-12-20", "2026-12-21", "2026-12-22"].map((d, i) => normalizeBodyDayPlain(d, { sleepMin: [300, 450, 480][i], steps: 7000 + i, hrSleepAvg: 57, awakeMin: 10, sleepStartMs: new Date(`${d}T00:10:00`).getTime() }));
  // コンディションは、くらべる日が7日分たまってから出る
  const before = Object.fromEntries(Array.from({ length: 7 }, (_, i) => `2026-12-${13 + i}`).map((d) => [d, normalizePhoneDay(d, { totalSec: 11520, apps: "[]", untilMs: new Date(2026, 11, Number(d.slice(8)) + 1).getTime() })]));
  r.phone = { ...before, "2026-12-20": normalizePhoneDay("2026-12-20", { totalSec: 11520, apps: JSON.stringify([{ n: "使ったアプリの印", s: 3900 }]), untilMs: new Date("2026-12-21T00:00:00").getTime(), bedSec: 1500, bedAtMs: new Date("2026-12-20T00:10:00").getTime() }) };
  r.dayRatings = { "2026-12-20": 2, "2026-12-21": 4, "2026-12-22": 3 };
  r.dayMiddle = ["2026-12-19"];
  r.phoneSkip = { apps: ["数えないアプリの印"], waste: ["むだなアプリの印"] };
  r.dayGoals = { sleepMin: 435, phoneMin: 135, phoneOffMin: 285 };
  r.sleepGoal = { bed: "23:45" };
  r.room = { "2026-12-20": { temp: 18.24, hum: 51 } };
  r.moodLogs = [{ id: "m", date: "2026-05-01", emotion: "e1", text: "気持ちの記録の印", createdAt: 0 }];
  r.emotions = [{ id: "e1", label: "気持ちの名前の印", group: "hard", hint: "" }];
  r.lifeLogs = [{ id: "l", userId: "u", date: "2020-04-01", title: "年表の印", detail: "年表のくわしい印", tags: [], createdAt: 0 }];
  r.workWords = [{ id: "ww", workId: "w", by: "p", byName: "家族の名前の印", text: "家族のひとことの印", createdAt: 0 }];
  r.works = [{ id: "w", childId: "c1", date: "2026-10-30", kind: "craft", photos: [{ ref: "写真の印|写真の印", w: 4, h: 3 }], note: "作品のひとことの印", createdAt: 0 }];
  r.growthLogs = [{ id: "g", childId: "c1", date: "2026-06-01", content: "子どもの記録の印。逆上がりができた", tags: [], createdAt: 0 }];
  r.family = [{ id: "c1", name: "花子", order: 0, birthDate: "2018-05-10", role: "child" }];
  r.annualEvents = [{ id: "a", label: "記念日の印", date: "05-20", people: [] }];
  r.people = { people: [{ id: "p1", name: "山田 太郎", category: "work", org: "会社の印", aliases: ["山田さん"], note: "人のメモの印" }, { id: "p2", name: "佐藤 次郎", category: "friend", org: "出てこない人の印" }], relations: [{ a: "p1", b: "p2", type: "friend" }] };
  r.companions = [{ id: "k", userId: "u", name: "鈴木 三郎", category: "friend", note: "前の人物名鑑の印", createdAt: 0 }];
  r.profile = { id: "u", name: "", birthDate: "1990-01-01", strengths: "強みの印", bodyRhythm: "体のリズムの印" };
  r.qa.answers = { l1: { mine: "釣りの印" }, l2: { ai: "下書きの印" } };
  r.qa.values = ["家族の印"];
  r.qa.collection = [{ id: "c", cat: "books", title: "好きなものの印", createdAt: 0 }, { id: "c2", cat: "k1", title: "いちばんの印", createdAt: 0 }, { id: "c3", cat: "time", title: "離れた好きの印", createdAt: 0 }];
  r.likes = { kinds: [{ id: "k1", label: "種類の印", own: true }], marks: { c2: { since: "2026-12-24", points: ["どこが好きの印"] }, c3: { until: "2026-12-25" } }, tops: { k1: [{ key: "c2", from: "2026-12-24" }] } };
  r.qa.history = [{ date: "2026-01-01", answers: { l1: { text: "前の答えの印" } }, values: [], reason: "見直した理由の印" }];
  r.strategies = [{ id: "s", userId: "u", category: "theory", kind: "lesson", title: "真理の印", detail: "真理のくわしい印", emotions: [], pinned: true, notes: [{ id: "n", date: "2026-02-02", text: "実感の印" }], fields: ["work"], foundDate: "2026-01-01", verdict: "none", strength: 2, createdAt: "" } as unknown as AskRecords["strategies"][number]];
  r.truthFields = [{ id: "work", label: "分野の印", color: "" }];
  const fav = { userId: "u", genreId: "manga", level: 2 as const, points: ["ポイントの印"], createdAt: 0, updatedAt: 0 };
  r.favorites = [{ ...fav, id: "f1", feeling: "like", title: "理由つきの好きの印", reason: "好きな理由の印" }, { ...fav, id: "f2", feeling: "dislike", title: "苦手の印" }];
  r.favoriteGenres = [{ id: "manga", label: "ジャンルの印", icon: "" }];
  r.favoriteInsights = [{ id: "i", date: "2026-03-01", text: "気づきの印" }];
  r.selfBook = { themeId: "x", a: { text: "昔の説明書の印" } };
  r.pastAsks = [{ id: "q", q: "前の質問の印", at: "2026-12-21", answer: "前の答えのAIの印" }];
  r.books = [{ id: "b", title: "本の印", kind: "book", authors: ["作者の印"], finishes: [{ date: "2026-03-01" }], score: 90, tags: [], note: "感想の印", quotes: ["引用の印"] }];
  r.todos = [{ id: "t", title: "ToDoの印", createdAt: 0, important: true }, { id: "t2", title: "済んだToDoの印", createdAt: 0, doneAt: "2026-12-20" }];
  r.shopMemo = "買い物メモの印";
  r.buckets = [{ id: "v", userId: "u", title: "VISIONの印", status: "want", category: "", detail: "VISIONのくわしい印", checklist: [{ id: "x", label: "段取りの印", isDone: false }], createdAt: 0 }];
  r.letters = [{ id: "y", userId: "u", title: "手紙の題名の印", content: "手紙の中身の印", category: "message" as never, date: "2026-01-01", createdAt: 0 }];
  r.monthPlan = { month: "2027-01", date: "2026-12-20", outlook: "作戦会議の印", points: ["作戦の気づきの印"], proposals: [] };
  let n = 0;
  const row = (date: string, name: string, amount: number, x = {}): AskRecords["money"][number] => ({ id: `r${++n}`, date, name, amount, bank: "口座の印 1234567", cat: "食費", ...x });
  r.money = [
    ...Array.from({ length: 11 }, (_, i) => row(`2026-${String(i + 1).padStart(2, "0")}-27`, "決まって出る印", -60000, { cat: "住宅" })),
    row("2026-08-14", "お金の明細の印", -62000, { cat: "趣味・娯楽", sub: "旅行" }), row("2026-12-20", "パン屋", -800),
  ];
  r.moneyEvents = [{ id: "e", title: "できごとの合計の印", from: "2026-08-13", to: "2026-08-15", ids: [r.money[11].id] }];
  r.balance = { items: ["株の印"], points: [{ date: "2026-11-30", total: 3_000_000, values: [1] }, { date: "2026-12-26", total: 3_111_222, values: [2] }] };
  r.banks = { "口座の印 1234567": [{ date: "2026-12-26", balance: 1_234_321 }] };
  r.counterItems = [{ id: "ci", userId: "u", title: "カウンターの印", mode: "count", usageType: "accumulation", targetDays: [], resetCycle: "none", order: 0, createdAt: 0 }];
  r.counterLogs = [{ id: 1, itemId: "ci", date: "2025-01-01", value: 7, createdAt: 0 }];
  r.experiments = [{ id: "x", userId: "u", title: "実験の印", status: "completed", result: "実験の結果の印", createdAt: 0 }];
  return r;
};
