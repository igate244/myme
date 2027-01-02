// src/store/askRecords.ts — AIに聞くための記録を、全部の種類まとめて読む（2026-12-26）
// 1つ読めなくても、ほかの分で答えられるようにする。読めなかった種類は failed に入れて、「記録が無い」と答えさせない。
import { summarizeRoom, parseRoomSamples } from "../domain/body";
import { emptyRecords, type AskRecords } from "../domain/askRecords";
import { fetchBodyDays, fetchPhoneDays, fetchRatings, fetchRoomDocs, loadCachedBodyDays, loadCachedPhoneDays, loadCachedRatings, loadCachedRoomDocs, type RoomDocs } from "../infrastructure/bodyRemote";
import type { Query } from "./queries";
import {
  annualEventsQ, bucketListQ, companionsQ, dailyInputsQ, dayGoalsQ, dayMiddleQ, dayRatingsQ, diaryIndexQ, diaryQ, familyMembersQ, favoriteGenresQ, favoriteInsightsQ, favoritesQ, growthLogsQ, legaciesQ, lifeLogsQ, likesQ,
  moneyBalanceQ, moneyBanksQ, moneyEventsQ, moneyMarksQ, moneyQ, moneyStartYearQ, monthPlanQ, oldRecordsQ, peopleQ, phoneSkipQ, profileQ, readingLogQ, selfAskQ, selfQAQ, shopMemoQ, sleepGoalQ, strategiesQ, todosQ, truthFieldsQ, worksQ, workWordsQ,
} from "./queries";

interface Reader {
  get<T>(q: Query<T>): Promise<T>;
}

/** からだ・部屋を何日前まで読むか（1日1件なので、読む回数もこれくらい） */
const BODY_DAYS = 400;

const roomAverages = (docs: RoomDocs): AskRecords["room"] => {
  const out: AskRecords["room"] = {};
  for (const [d, s] of Object.entries(docs)) {
    const x = summarizeRoom(parseRoomSamples(s), 0, Number.MAX_SAFE_INTEGER);
    if (x) out[d] = { temp: x.tempAvg, hum: x.humAvg };
  }
  return out;
};

/** bodyDays：からだ・スマホ・部屋を何日前まで読むか */
export const loadAskRecords = async (store: Reader, uid: string, today: string, bodyDays = BODY_DAYS): Promise<AskRecords> => {
  const none = emptyRecords(today);
  const failed: string[] = [];
  const read = async <T>(label: string, p: Promise<T>, fallback: T | (() => T)): Promise<T> => {
    try {
      return await p;
    } catch (e) {
      console.error(label, e);
      failed.push(label);
      return typeof fallback === "function" ? (fallback as () => T)() : fallback;
    }
  };
  const q = <T>(label: string, query: Query<T>, fallback: T): Promise<T> => read(label, store.get(query), fallback);
  const money = read(
    "お金",
    Promise.all([store.get(moneyQ), store.get(moneyStartYearQ), store.get(moneyMarksQ), store.get(moneyEventsQ), store.get(moneyBalanceQ), store.get(moneyBanksQ)]).then(
      ([rows, start, marks, events, balance, banks]) => ({ money: rows, moneyStart: start, moneyMarks: marks, moneyEvents: events, balance, banks }),
    ),
    { money: none.money, moneyStart: none.moneyStart, moneyMarks: none.moneyMarks, moneyEvents: none.moneyEvents, balance: none.balance, banks: none.banks },
  );
  const [entries, idx, inputs, ratings, body, phone, room, lifeLogs, growthLogs, works, workWords, family, annualEvents, people, companions, profile, qa, likes, strategies, truthFields, favorites, favoriteGenres, favoriteInsights, pastAsks, reading, todos, shop, buckets, letters, monthPlan, sleepGoal, dayGoals, dayRatings, dayMiddle, phoneSkip, old, bought] =
    await Promise.all([
      q("日記", diaryQ, none.entries),
      q("日記の要約", diaryIndexQ, none.idx),
      q("インプット", dailyInputsQ, none.inputs),
      read("体調", fetchRatings(uid), loadCachedRatings),
      read("睡眠・歩数", fetchBodyDays(uid, bodyDays), loadCachedBodyDays),
      read("スマホの使用時間", fetchPhoneDays(uid, bodyDays), loadCachedPhoneDays),
      read("部屋の温度", fetchRoomDocs(uid, bodyDays), loadCachedRoomDocs),
      q("年表", lifeLogsQ, none.lifeLogs),
      q("子どもの記録", growthLogsQ, none.growthLogs),
      q("子どもの作品", worksQ, none.works),
      q("作品へのひとこと", workWordsQ, none.workWords),
      q("家族", familyMembersQ, none.family),
      q("毎年の日", annualEventsQ, none.annualEvents),
      q("人", peopleQ, none.people),
      q("前の人物名鑑", companionsQ, none.companions),
      q("プロフィール", profileQ, none.profile),
      q("自分の説明書", selfQAQ, none.qa),
      q("好きの種類と時期", likesQ, none.likes),
      q("真理図鑑・名言", strategiesQ, none.strategies),
      q("真理図鑑の分野", truthFieldsQ, none.truthFields),
      q("好きなもの", favoritesQ, none.favorites),
      q("好きなもののジャンル", favoriteGenresQ, none.favoriteGenres),
      q("好きなものの気づき", favoriteInsightsQ, none.favoriteInsights),
      q("前に聞いたこと", selfAskQ, []),
      q("読書記録", readingLogQ, { books: none.books }),
      q("ToDo", todosQ, none.todos),
      q("買い物メモ", shopMemoQ, { text: "", updatedAt: 0 }),
      q("VISION", bucketListQ, none.buckets),
      q("手紙", legaciesQ, none.letters),
      q("作戦会議", monthPlanQ, none.monthPlan),
      q("寝る時刻の目標", sleepGoalQ, none.sleepGoal),
      q("睡眠とスマホの目標", dayGoalsQ, none.dayGoals),
      q("今日の一日", dayRatingsQ, none.dayRatings),
      q("今日の一日の前の記録", dayMiddleQ, none.dayMiddle),
      q("アプリの分け方", phoneSkipQ, none.phoneSkip),
      q("前の形の記録", oldRecordsQ, { moodLogs: [], experiments: [], counterItems: [], counterLogs: [], emotions: [], selfBook: undefined }),
      money,
    ]);
  return {
    today, entries, idx, inputs, ratings, body, phone, room: roomAverages(room), lifeLogs, growthLogs, works, workWords, family, annualEvents, people, companions, profile, qa, likes, strategies, truthFields,
    favorites, favoriteGenres, favoriteInsights, pastAsks, books: reading.books, todos, shopMemo: shop.text, buckets, letters, monthPlan, sleepGoal, dayGoals, dayRatings, dayMiddle, phoneSkip, ...old, ...bought, failed,
  };
};
