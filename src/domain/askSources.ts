// src/domain/askSources.ts — MYMEが集めている記録の種類と、「AIに聞く」への渡し方の一覧（1か所だけ。2026-12-26）
//
// 記録の種類を増やしたら、ここに1行足す。足し忘れ・渡し忘れは tests/askSources.test.ts で落ちる
// （保存先の一覧とくらべる／作りものの記録を全種類入れて、本当に文に出てくるかを見る）。
export type AskHow =
  /** 要約を毎回渡す＋くわしい中身は質問に合う分だけ */
  | "always"
  /** 目次から選ばれたとき・言葉が当たったときだけ */
  | "chosen"
  /** そのことを聞かれたときだけ */
  | "asked"
  /** 渡さない */
  | "never";

export interface AskSource {
  /** 保存先：表の名前、settings/設定の名前、users/{uid} の下のほかの置き場所 */
  store: string;
  label: string;
  how: AskHow;
  /** 渡さない理由・気をつけること */
  note?: string;
}

const s = (store: string, label: string, how: AskHow, note?: string): AskSource => ({ store, label, how, ...(note ? { note } : {}) });

export const ASK_SOURCES: AskSource[] = [
  /* 日記 */
  s("diaryMonths", "日記（本文・タグ・場所の名前・気温）", "always"),
  s("diaryIndex", "日記の要約", "chosen", "軽いモデルが読む日を選ぶのに使う"),
  s("settings/dailyInputs", "インプットの1行（前の記録）", "always"),
  /* 体調・からだ */
  s("settings/dayMarks", "今日の一日（1〜4）", "always"),
  s("settings/dayRatings", "今日の一日の、5段階だった頃の記録", "always", "5→4、4→3に直して、1〜4と一緒に渡す。まん中の3はそのまま"),
  s("bodyRatings", "その日の体調（良・並・悪）", "always"),
  s("settings/phoneSkip", "アプリの分け方（むだ・数えない）", "chosen", "コンディションを日ごとに並べるときだけ"),
  s("health", "睡眠・歩数・心拍・血中酸素・運動", "always", "1年分まで"),
  s("phone", "スマホの使用時間（合計・よく使ったアプリ・寝る前1時間）", "always", "1年分まで。毎回渡すのは月ごとの平均だけ"),
  s("settings/dayGoals", "睡眠の長さとスマホの、1日の目標", "chosen", "コンディションを日ごとに並べるときだけ"),
  s("settings/sleepGoal", "寝る時刻の目標", "chosen", "睡眠の点を日ごとに並べるときだけ"),
  s("room", "部屋の温度と湿度", "always", "日ごとの平均にして、1年分まで"),
  /* 年表・家族・人 */
  s("lifeLogs", "年表", "always"),
  s("growthLogs", "子どもの記録", "always"),
  s("works", "子どもの作品（だれの・いつ・種類・ひとこと）", "always", "写真そのものは渡さない。毎回渡すのは年度ごとの数だけ。選んで渡すのは、ひとことのある作品"),
  s("settings/pastGrowth", "昔の日記から成長に入れた分の控え", "never", "入れた記録の id だけ。中身は子どもの記録として渡る"),
  s("workWords", "作品へのひとこと（本人と家族）", "chosen", "その作品と一緒に渡す"),
  s("familyMembers", "家族", "always"),
  s("settings/annualEvents", "毎年の日（記念日）", "always"),
  s("settings/people", "人と関係（人間図鑑から）", "chosen", "名前が出てくる人の説明だけ"),
  /* 自分 */
  s("settings/profile", "プロフィール・自己分析", "always"),
  s("settings/selfQA", "自分の説明書・価値観・好きなものの一覧", "always"),
  s("settings/likes", "好きの種類・いつから・どこが好き・いちばんの移り変わり", "always"),
  s("strategies", "真理図鑑・名言", "always"),
  s("settings/truthFields", "真理図鑑の分野の名前", "chosen"),
  s("favorites", "好きなもの・苦手なもの（理由つき）", "always"),
  s("settings/favoriteGenres", "好きなもののジャンルの名前", "chosen"),
  s("settings/favoriteInsights", "好きなものを見つめ直した気づき", "chosen"),
  s("selfAsk", "前にAIに聞いたことと答え", "chosen", "AIの答えだと断って渡す"),
  /* 読書 */
  s("readingLog", "読書記録（点数・感想・引用）", "always"),
  /* これから */
  s("settings/todos", "ToDo", "always"),
  s("settings/shopMemo", "買い物メモ", "always"),
  s("bucketList", "VISION（やりたいこと）", "always"),
  s("settings/monthPlan", "月初の作戦会議", "always"),
  s("legacies", "未来への手紙", "asked", "手紙のことを聞かれたときだけ（ふだんは何通あるかだけ）"),
  /* お金 */
  s("moneyMonths", "お金の明細", "always", "口座やカードの番号のような長い数字は消す"),
  s("settings/moneyStartYear", "家計簿として見る最初の年", "always"),
  s("settings/moneyMarks", "明細の分け方の印", "always", "計算に使う"),
  s("settings/moneyEvents", "できごとの合計", "always"),
  s("settings/moneyBalance", "株なども入れた残高", "always"),
  s("settings/moneyBanks", "銀行口座の残高", "always"),
  /* 今は画面の無い古い記録（残っていれば渡す） */
  s("moodLogs", "気持ちの記録（前の形）", "chosen"),
  s("settings/customEmotions", "自分で足した気持ちの名前（前の形）", "chosen"),
  s("companions", "人物名鑑（前の形）", "chosen"),
  s("experiments", "実験（前の形）", "chosen"),
  s("counterItems", "カウンター（前の形）", "chosen"),
  s("counterLogs", "カウンターの記録（前の形）", "chosen"),
  s("settings/selfBook", "昔のテーマ別の自分の説明書（前の形）", "chosen"),
  /* 渡さない */
  s("settings/daySwitches", "日ごとのスイッチ（名前・付けた日）", "never", "本人だけのもの"),
  s("photoThumbs", "写真と動画そのもの", "never", "枚数だけ伝える"),
  s("settings/growthShare", "成長を共有している家族の一覧", "never", "メールアドレス"),
  s("settings/growthShareSeen", "家族が最後に開いた時刻", "never", "記録ではない"),
  s("videoLooks", "動画を見る許しの控え", "never", "記録ではない"),
  s("workSlots", "家族の写真のための空のファイル", "never", "記録ではない"),
  s("familyAsk", "家族が sukulog でAIに聞いたことと答え", "never", "聞いた人だけのもの。MYME からは読まない"),
  s("familyAskCount", "sukulog でAIに聞いた回数", "never", "記録ではない"),
  s("settings/widget", "ホーム画面のウィジェット用の写し", "never", "ほかの記録から作ったもの"),
  s("settings/homePhoto", "ホームの写真の位置", "never", "記録ではない"),
  s("settings/geminiKey", "AIの鍵", "never", "鍵"),
  s("settings/geminiWords", "単語帳", "chosen", "名前を正しく読むための言葉として、いつも添える"),
  s("settings/geminiStyle", "文体の説明書", "never", "声で日記を書くときの道具"),
  s("settings/readingLogMeta", "読書記録を取り込んだ日時", "never", "記録ではない"),
  s("settings/driveLink_reading", "取り込むファイルの場所", "never", "記録ではない"),
  s("settings/driveLink_zukan", "取り込むファイルの場所", "never", "記録ではない"),
  s("settings/serverBackup", "バックアップの設定", "never", "記録ではない"),
  s("settings/serverBackupLast", "バックアップの結果", "never", "記録ではない"),
  s("settings/moneyOnTimeline", "年表にお金を出す年", "never", "見せ方の設定"),
  s("settings/selfReviewedAt", "説明書を見直した日（前の形）", "never", "見直しの記録は「自分の説明書」に入っている"),
];
