# CLAUDE.md — 開発エージェント向けメモ

このリポジトリは、オーナーが**スマホだけ**で開発・運用している個人用PWA「MYME（ライフログ）」。
変更依頼はスマホのClaudeアプリから来る。オーナーは「開発したいのではなく、自分用のアプリを作って使いたいだけ」。git・デプロイは全部こちらでやる。

## 守ること
- **実データが入っている。既存データを壊さないのが最優先**
  - **保存の土台は `src/store/` に1つだけ（2026-12-25 作り直し）**：画面 → `recordStore.ts`（読み書きの窓口）→ `cloudBackend.ts`（Firestore、普段はこちら）か `localBackend.ts`（端末だけ・`?demo`）。どちらを使うかは localStorage `myme.storage`（"cloud" ならクラウド）で `infrastructure/storageMode.ts` が選ぶ
    - 読む：画面は `useLive(〇〇Q)`（`store/queries.ts` に1つずつ）。手元の写しがすぐ出て、変わると自動で新しくなる。自分で読み直す仕組みやモジュールの控えは作らない
    - 書く：**「今の中身 → 次の中身」の関数で渡す**（`changeTodos((list) => [...list, x])` など）。一覧や設定を丸ごと渡して上書きする口は作らない（読み終わる前に押すと全部消える事故があった）。関数は2回呼ばれるので、新しい id・時刻は外で作る
    - 表・設定を足すとき：`store/tables.ts`（表だけ）、`queries.ts`、**`domain/backup.ts` の一覧**（足し忘れると戻したときに消える）
    - 確かめ：`tests/store.test.ts`（偽の Firestore は `tests/fakeFirestore.ts`）
  - クラウドへの移しかえ：設定の「記録をクラウドに移す」→ `CloudMigration.tsx`。書き出し（スマホ＋ドライブ）→ `migrateToCloud.ts` で写す → サーバーの件数とくらべる → 本人が「切り替える」。端末内の記録は消さない。「自分」から端末の記録に戻せる
  - Firestore の置き場所：表は `users/{uid}/{Dexie と同じ表の名前}/{id}`（counterLogs の id は数字を文字にしたもの）、プロフィールと appSettings は `users/{uid}/settings/{名前}` の `value`。からだの `health`・`room`・`bodyRatings` とは別
  - Firestore のルールは `firestore.rules`（持ち主の uid だけ読み書きできる）。公開用のサービスアカウントにはルールを反映する権限が無いので、変えたら Firebase コンソールのルール画面に貼ってもらう
  - バックアップは `src/domain/backup.ts` の一覧（TABLE_SECTIONS・SETTING_SECTIONS）で書き出し・読み取り・置き換え・件数の確認が全部決まる。毎朝4時のサーバーの形（`kind: serverBackup`）も読める。戻すときは先に全部書いてから、無いものを消す
  - データはスマホのブラウザ内（IndexedDB `MymeDatabase`）にある。`src/infrastructure/db.ts` の過去のバージョン定義は消さない。表を足すときは version を上げて追記
  - 旧形式のデータは `src/domain/models.ts` の `normalizeXxx()` が吸収する。項目名を変えるときは normalize で旧名も読む
  - バックアップ JSON のキー名（`ExportedData`）は変えない（旧 MYME のバックアップを読めなくなる）
  - Firebase プロジェクト（myme-c829c）と公開アドレスは変えない。ログインの uid とアドレス（オリジン）が端末内データの持ち主キーになっている
- 変更したら `npm run typecheck`・`npm test`・`npm run build` が通ることを確認してから main に push する（push＝本番公開）
- **スマホで見る前提**。画面を変えたら、スマホ幅（390px）で長い文字・長いURL入りのデータを入れてスクリーンショットを撮り、横にはみ出していないか自分で見る
  - grid は `gridTemplateColumns: "minmax(0, 1fr)"` のように最小幅0を指定する（長い1行で列が画面より広がる事故があった）
  - `npm run dev` → http://localhost:5173/?demo でログインを省いて見られる
  - ホームは2列のタイル（オーナーの好み）
- 依存パッケージは増やさない（react / react-dom / dexie / esbuild / tsx、型チェック用に typescript / @types/react / @types/react-dom だけ）。Firebase SDK は gstatic から動的 import
- 見た目は「落ち着いたデザイン」の範囲で。ゲーム風の言い回し・ネオン・太い枠・紫や青のグラデーションは使わない。色と面は `src/components/uiStyles.ts` のトークンから（下の「見た目の決まり」）
- オーナーへの報告は短く、くだけた日本語で。結果と「スマホで何をすればいいか」だけ

## 構成（2026-12-19 作り直し → 同日「仕組み3・見た目C」）
- 前提：毎日の日記は別のアプリ（10年日記）で書いている。MYME は節目・家族の出来事・未来・自分の説明書の場所で、毎日書かせる仕組みは入れない
- 見た目：暖かみのあるダーク（墨・生成り・砂色）。色は `uiStyles.ts` に集めてある。下のタブ（`BottomNav.tsx`）は ホーム／日記／年表／VISION／資産（2026-12-26 本人と決めた並び。前は年表の次が「お金」で、本人が「資産」に改めて右はしへ。ToDoの全部と CORE はホームの中、からだは日記の中から開く）。右下の「＋」（`WriteButton.tsx`）で何を残すか選ぶと、開いた先ですぐ新規入力が出る（`src/navigation.ts` の setNewIntent / takeNewIntent）
- **見た目の決まり**（v3.0、2026-12-27。本人の仕様書「Dark Glass UI」＋「さらにブラッシュアップさせてもらって構わない」→ 絵で A 仕様どおり／B 金の光 → 本人「bの外枠線をうっすくしてほしい／元のやつもなかなか良かった。元のに近い印象で、スタイリッシュに」→ 描き直しに「やってくれ！」。戻し先 `keep/before-new-look`＝v2.100）
  - 面：カードは `...glass`（上が少し明るい半透明の面。枠線はほとんど見えない細さのまま強くしない）。中の小さい面は SURFACE_2、下から出るシートと上に重なるものは透けない SOLID
  - 金の塗り（`lit`）は1画面に1つだけ：日記の入口・＋・保存など、いちばん押してほしいもの。選んだもの（期間・人など）は `soft`（うすい金の面と金の文字）、体調・一日のつまみとオンのトグルだけは `pickedGold`（`lit` より一段暗い金と暗い文字。v3.7。うすい金は本人「鈍い」、明るい金は「もう一段暗めで、暗すぎない感じで」）、選んでいないほうは `choice`（線なしのうすい面）
  - 大きい数字は `NUM`（太さ400）。太字は見出しと大事な言葉だけ。線の絵の太さは STROKE
  - 本物のぼかし（backdrop-filter）は上の段と下のタブだけ。カードにもかけるとスクロールが重くなる（測った）。背景のほんのりした光は `index.css` の body::before（動かない1枚）
  - 下のタブとホームの「AIに聞く」は浮いた1枚の続き。開いているタブは金の絵と明るい文字だけで、塗らない
- **年表**（`#/timeline`、`KirokuSection.tsx`、`src/components/kiroku/`、集計は `src/domain/timeline.ts`）：旧ライフログ＋旧子どもの記録を1本の年表に。上の家族の丸いアイコン（`PersonRow.tsx`）で目線を切り替え（`isRelated`：出来事の `people`（無い古い記録は自分だけ）か、本文に名前が出てくるもの。子どもの記録はその子）。誕生と毎年の日の始まりは自動で出す（保存はしない）。上に「これから」（近い3つ）と「この日の過去」
  - 家族は `familyMembers`（`role`：partner / child / other。無い古いデータは child）。人物名鑑（画面なし）から名前と誕生日を持ってこられる
  - 毎年の日（結婚記念日など）は appSettings の `annualEvents`（バックアップにも入る）
- **ホーム**（v2.91で飾りの写真を無くした。v2.76、2026-12-26、本人の案のダッシュボード。v2.74 は「さみしい・デザインがイマイチ」→ 3案から「写真の案」→「写真は固定の1枚・買い物メモを足す」。`components/home/`）：いちばん上の1段（日付・日記の入口）・からだ（コンディションの輪・睡眠・スマホ）・今日の一日・ToDoと買い物メモ（1枚のカード）・誕生日（v2.84、ふだんは1行）・残高（横いっぱい）・知ると遺す（横に2つ）・下に固定の「AIに聞く」（v2.81。v2.83 で残高と知る・遺すを大きく戻した）。要点だけ、右下の＋は置かない。**見た目を直すときは、ToDo が多い朝と、日記を書いて ToDo が0件の夜の両方を描いて確かめる**
  - 飾りの写真は無い（v2.91、2026-12-27 本人「ホームの写真のとこは消して情報量を増やそう」）。前に選んだ1枚の設定 `homePhoto` = `{id, x, y}` と写真 `photoThumbs/homePhoto` は**消さない**（バックアップにも入れ続ける。`domain/homePhoto.ts`）。出す部品（`HeroCard`・`HomePhotoSheet`・`useHomePhoto`、`PhotoGalleryPage` の `onPick`）は枝 `keep/before-no-photo`（v2.90）にある
  - いちばん上は1段（`TopBar`）：日付・日記の入口（日記・話す・写真）・検索・設定。下に送っても残る（v2.92、本人「日記と日付のところとかは固定にして」。`fixedHeaderStyle` と同じ sticky）。ホームの中では書かせない（書く場所が2つになると下書きや写真が外れる）。`setNewIntent("diary"|"voice"|"photo")` ＋ `markFromHome` で日記のタブの `DiaryEditor` を開き、書かずに閉じたらホームへ戻る。書いてとは言わない。書いた日はチェックだけになって（v3.3、本人「日記の文字は不要、書いてない時に日記、書いてればチェックマークでオーケー」。戻し先 `keep/before-check-only`）、押すとその日の日記（話す・写真は、書いた日もその日記に足せる）。書いた文は出さない
  - 買い物メモ（`todo/ShopMemo.tsx`、決まりは `domain/shopMemo.ts`、設定 `shopMemo` = `{text, updatedAt, before}`）：1つの枠に書くだけ。品物ごとに分けない・丸を付けない（本人「単一枠でいい」）。「ToDoの全部」にも同じものを出す。0.6秒手を止めると残る。書いている途中は localStorage `myme.shopMemoDraft` に控え、残しきれなかった分は次に開いたとき入れる。行を消したら消す前を1つ残す（`before`）。ほかの端末で足された行は消さずにつなぐ（`joinMemo`）
  - からだ（`MoodPanel`、v3.5 で形を変えた。2026-12-27 本人「コンディショングラフはかなりいい感じなのだがその横は格好悪いな」→ 絵2つから「小さい輪で公開」。戻し先 `keep/before-small-rings`）：左にコンディションの輪、横に睡眠（時間）とスマホの使用時間の小さい輪（`SideRings.tsx`。1周＝1日の目標。睡眠は届いたら輪がつながって ✓、長く寝た分は足さない。スマホは超えた分だけ別の色で重ねる。前は14日の平均。途中の日は「今のところ」、届いていない日は点線と「–」）。数字とギザギザの14日の線は外した（日ごとの動きは、からだの「推移」）。輪を押すとからだのその日へ（`setBodyStart`）。歩数は出さない。多い少ないを、色や言葉で決めつけない
  - その下に **体調（良・並・悪）と一日（1〜4）の1行**（日記と同じ `hibi/DayRow`）。上の輪と同じ日のもの。前は「今日の一日」が別のカード（`DayCard`）で、付け忘れた翌朝は昨日が先に出た。今は ‹ で昨日に戻って押す（絵と一緒に伝えて、本人が選んだ）。催促はしない。日付は横に払う（`hooks/useSwipeDays.ts`、画面のはし28pxからの動きは「戻る」なので拾わない）か ‹ › で90日前まで。ホームを離れる・5分より長く裏に置く・日をまたぐと今日に戻す。からだの「今日」も同じ払い方。バンドもスマホも記録が無い人には、輪は出さず、この1行だけ
  - ToDo（`TodayTodos`）は期限を過ぎた分と今日の分、5件まで。今日の分が無ければ「このあと」を3件。済みにしたものはホームを離れるまでその場に残す。部品は `todo/TodoParts`・`todo/useTodoList` を「ToDoの全部」と共有
  - いちばん下は「知る」（自分の説明書。前の名前は CORE）と「遺す」（未来への手紙）のタイルを横に2つ（v2.78、並べ方も名前も本人が選んだ。v2.81 で小さくしたら「前のサイズのほうがいいな」）。画面に「CORE」とは書かない（前から残っているToDoの題名や、下の説明の中の CORE は「知る」のこと）。手紙は `#/jibun/legacy` をホームのすぐ上に積むので、戻るとホーム。中身や宛先はホームに出さない
  - 誕生日（`BirthdayCard`、計算は `domain/birthdays.ts`。v2.84、本人「知り合いの誕生日が良いな／人間図鑑の定期バックアップから自動で」）：家族と図鑑の人を近い順に1行で（v2.96〜。入りきらない人は途中で切らずに出さない）。7日前からは目立つ形に変わり、年齢と「準備」が付く。先のことでも必ず出す。家族と図鑑の同じ人は1つにまとめる（家族の呼び方で）。亡くなった人・自分は出さない。図鑑の「家族カード」（相手の子どもなど）は入れていない
  - 残高（`BalanceCard`）は金額と線を最初から出す（2026-12-26 本人「金額も出しちゃっていい」。大きさは v2.83、本人「もう少し大きくて良いよ」）。押すと「資産」のタブ
  - 行き来（`App.tsx`）：履歴の `depth`（ホームから何枚目か）で、ホームへはまとめて戻る。重なった画面からタブを押したときは1枚目まで戻ってから置きかえる（`jump`）。シートを同時に閉じるときは `useBackClose` が枚数分を `history.go(-n)` で1回で戻る（`back()` を続けて呼ぶと1回しか戻らないことがある）
  - 戻し先：`keep/before-no-photo`（v2.90、写真があった形）、`keep/before-memo`（v2.75）、`keep/before-home2`（v2.74）、`keep/before-home`（v2.73）
- **ToDo**（全部は `#/todo`、`TodoSection.tsx`。12-26 まではこれがホームだった。12-20 夜に「やること」から改名、本人の希望。重要 `important`（2段階）は同じ見出しの中で上・色つき、くり返しの次の回に引き継ぐ）（2026-12-20、`TodoSection.tsx`・`src/components/todo/`・並べ方は `src/domain/todos.ts`）：近いうちにやること（おむつを買う、など）。人生でやりたいこと（これから）とは分けた。上の1行で足し、期限は 今日／明日／今週末／今月中／日付 から選ぶ（選ばなければ「いつでも」）。丸で済み、済んだものは2週間「済んだこと」に見える。くり返し（`repeat`：毎週の曜日・毎月の日にち（31＝末日）・毎年の日付）は済みにすると次の回を足す（`completeTodo`、取り消すと次の回を消す `uncompleteTodo`）。データは appSettings の `todos`（1つの配列、バックアップ・書き出しにも入る）。年表の上に「今日やること」を出す
- **日々**（2026-12-20、`HibiSection.tsx`・`src/components/hibi/`・読み取りと並べ方は `src/domain/diary.ts`）：毎日の日記（10年日記からの引っ越し先）＋その日のからだ。上で日付を動かす（押すとカレンダー）→ その日の日記 → からだ（睡眠、押すと `#/body`）→ 同じ月日の過去の日記。探す（言葉・タグ）。下の「10年日記から取り込む」で書き出しテキストを読む（`parseTenNikki`。id は `10n-日付-その日の何件目` なので何度取り込んでも二重にならない。MYMEで直した日記は `edited` で残す）
  - クラウドでは月ごとに1文書 `users/{uid}/diaryMonths/{YYYY-MM}` = `{ entries: DiaryEntry[] }`（読み込み回数を減らすため。最大の月で約11KB）。端末内 DB は v6 の `diary` 表。バックアップ・書き出しにも入る
  - 写真は Google ドライブの「MYME 日記写真」フォルダ（MYMEが作る。許可は drive.file のまま）。日記には写真の id だけ持つ（「大きい写真の id|小さい写真の id」。大きいのは長い辺1600px、小さいのは360pxで一覧用・端末の Cache Storage にも控える。画面に入ってから読む）。10年日記の書き出しには写真・時刻・天気マーク・メモ・記念日は入っていない
  - 過去写真（10年日記の「写真」書き出し、名前は `YYYY_M_D-N.jpg`）は日々の「10年日記の写真を取り込む」（`hibi/PastPhotoImport.tsx`）。drive.file では本人が置いたフォルダは読めないので、端末のファイル選びでまとめて選んでもらう → 名前の日付の日記に `attachDiaryPhotos` でつける（その日のいちばん先の日記。無ければ `10p-日付` の写真だけの日記）。ドライブには `10n_元の名前.jpg` で置き（ドライブから取り込むときは files.copy でドライブの中だけで写す）、小さい写真はクラウドの photoThumbs `大きいid#t` にだけ置く（前の版の `_小.jpg` があればその形のまま使う）。同じ名前があれば置き直さない＝選び直せば続きから。10並列。「ドライブの「過去写真」から全部取り込む」はこのときだけ drive.readonly を別のトークンで取り（メモリのみ）、本人の「過去写真」フォルダを一覧して読む。終わる・やめる・閉じると revoke（連携ごと外れるので「ドライブをつなぎ直す」を出す）。戻すときは `keep/before-past-photos`
  - 一覧の小さい写真はクラウドにも置く（`users/{uid}/photoThumbs/{小さい写真のid}` = `{data: data:URL}`、前の大きいだけの形は `大きいid#t`）。ドライブのトークンは1時間で切れて画面なしに取り直せないことが多く、毎回「ドライブにつなぐ」になっていたため（2026-12-20）。探す順は 端末の控え → クラウド → ドライブ（`hibi/photoThumbs.ts`）。つながっている間に `backfillThumbs` が前の写真の分を裏で置く（済みは localStorage `myme.thumbsSaved`）。大きい写真は押したとき、切れていれば先に signIn してから読む
  - 分析（`#/stats`、`hibi/DiaryStatsPage.tsx`、計算は `diaryStats`）：日記・文字（空白と改行は数えない）・写真・タグ、書いた日・平均・いちばん長い日・場所数、年ごと、月ごとの書いた日数（年を選ぶ）、よく使うタグ、よく書いた場所。日々の上の「分析」から。「探す」は 2026-12-20 に「検索」へ改名（本人の指定）
  - **体調と一日の1行**（`hibi/DayRow.tsx`、v3.2、本人「3つの丸にして、今日の一日と合わせて1行にして入力に特化させよう、点数と睡眠時間は不要」「見た目は日記の中に混ぜてしまおう」）：その日の最後の日記のカードの中のいちばん下に、枠なしで、体調（良・並・悪）と一日（1〜4）の丸を並べる。日記の無い日は「日記を書く」の点線の枠の中。先の日には出さない。押すだけの行なので、点・時間・説明は足さない。見出しは「体調」「一日」だけ（本人「それが分かるよう書いてしまえばいい、短くね」）。5段階の頃のまん中（3）の日だけ、下に小さく「前の付け方で 3 / 5」。日記の文には書かない。カードは2回たたくと書く画面が開くので、行の中のタップは伝えない
  - **スライダー**（v3.7、`hibi/SlidePick.tsx`。日記・ホーム・からだの「今日」で同じ部品）：溝の中を金のつまみがすべる。まだ選んでいない日は、つまみを出さない。もう一度押すと消える。すべらせるのは、つまみをつかんだときだけ（ほかの所からの横の動きは、前の日・次の日）。縦に動かしたら変わらない。金は `pickedGold`（3.5までの鈍い金と、3.6の明るい金のあいだ。本人「もう一段暗めで、暗すぎない感じで」）。戻し先 `keep/before-switches`＝v3.6
  - **日ごとのスイッチ**（v3.7、本人「とにかく任意を4つで、テーマは変えられる」「トグルスイッチ横に4つ並べて」「スイッチの上に小さい文字で項目名入れて」）：`src/domain/switches.ts`、保存は設定 `daySwitches` の1つ（themes・slots・days）。名前を付けた枠だけ、体調と一日の下に出る。設定（`SwitchSettingsCard.tsx`）で「名前だけ直す」と「別のテーマに変える」を分ける。記録はテーマごとなので混ざらず、前のテーマに戻せば続きから使える。過去の日には、その日に使っていたテーマが出る
    - **中身や名前の例を、コード・試験・見本・コミット・更新の説明に書かない**（リポジトリが公開。本人だけのもの）。試験や絵では「項目1」のように書く。AI・朝のToDo・ウィジェットに渡さない（`tests/switches.test.ts` が、読んでよいファイルの一覧で見張る）。バックアップには入る
    - くらべる所は、からだの分析（`body/SwitchCard.tsx`）。オフは、そのテーマを使っていた間で、体調か一日を付けた日だけ。どちらも7日そろうまで数字を出さない。「その日」と「その夜から次の日」（夜の睡眠は次の朝の日付の記録）の両方。平均のぶれの2.6倍をこえた差だけを差と言い、理由とは言わない
  - 写真の一覧（`#/photos`、`hibi/PhotoGalleryPage.tsx`）：日記の写真を新しい月から4列で（年で絞れる、12か月ずつ「もっと見る」）。押すと `setHibiDate` でその日を日々に出す（`navigation.ts`）。日々の上の「写真」から。2026-12-20 本人が提案から1だけ採用（家族で絞る・ロック・地図・気分スタンプは見送り）
  - 日記の枠（今日も過去も）のどこをダブルタップしても編集を開く（1回押しでは開かない。写真などのボタンは数えない。2026-12-20 本人の指定）
  - 日記の編集画面（2026-12-20 作り直し、本人「ダサい」）：上は ✕・日付・⋯（消す）・保存。真ん中は本文、写真は横に並ぶ小さい列、タグと場所は小さく1行（押すと直す）。下に道具の列（🎙話す・🖼写真動画・📍場所・#タグ、右に文字数）。タグと場所は道具の上に開く。キーボードが出たら見えている範囲（visualViewport）に合わせて高さを変え、道具がキーボードの上に乗る（`hooks/useKeyboardViewport.ts`）
  - 日記の下書き：書いている途中を localStorage `myme.diaryDraft:{日記id|new:日付}` に控え（`src/domain/diaryDraft.ts`）、開き直すと「下書きから続けてる」＋「捨てる」。保存・削除で消す
  - 写真・動画はその場では上げない（2026-12-20〜、`hibi/uploadQueue.ts`）：選ぶと端末の別DB `MymeUploads` に置き、日記には `pending:id` で入れてすぐ保存できる。ドライブにつながっていれば写真はすぐ、動画は Wi-Fi のときに裏で上げ、上がったら日記の pending を本物に差し替え（控え localStorage `myme.uploadDone`）。日々の上に「アップ待ち」と「今すぐ上げる」（押した流れでつなぎ直して動画も上げる）。日記から外した待ちは6時間後に消す
  - 日記に出てこない写真（2026-12-26、v2.69）：写真は下書きに入っているだけでもドライブに上がるので、保存せずに閉じる・読み終わる前に＋で「新しい日記」として開いて保存する、で写真だけ日記から外れていた。直し方：読み終わるまで書く画面を開かない（`pendingOpen`）／保存していない続きは日記の下に出す（`hibi/DraftNote.tsx`、`draftLeft`）／下書きより後に保存された日記は今の文を残して写真を足す（`settleDraft`。だから裏のアップでは `updatedAt` を動かさない）／ドライブにあるのにどの日記にも無いものは `hibi/UnlinkedPhotos.tsx` が名前の日付（`日付_時刻.jpg`）で探して「日記に入れる」。本人が外した写真は `hibi/photoIgnore.ts` に控えて出さない
  - 動画（2026-12-20）：日記の「＋写真・動画」で選ぶ。ドライブの「MYME 日記写真」に resumable で置き（5MB超えのため）、photos に `video:id` で入れる。最初の1コマ（360px）をクラウド photoThumbs `id#t` に。一覧は▶つき、押すとドライブの再生画面（`drive.google.com/file/d/id/view`）。小さい絵の裏での移し替え（backfill）は動画を飛ばす。10年日記では動画は有料だったので昔の動画はない。ドライブは5TBあるので容量の確認は出さない（本人）
  - 場所と気温（2026-12-20、本人「押したときだけ」）：日記の「📍 今の場所」を押すと位置情報 → Nominatim（県・市）と Open-Meteo（気温）に緯度経度だけ送って入れる（`src/utils/locate.ts`）。自動では取らない。場所を手で変えると気温は外す
  - Gemini（2026-12-20、有料枠で使う）：キーは設定「Gemini（AI）」に貼る → `settings/geminiKey`（バックアップの書き出しには入らない）。呼ぶのは `src/infrastructure/gemini.ts`（モデルは `gemini-flash-latest`）、受け渡しは `src/domain/aiDiary.ts`
    - 声で日記：日記の「🎙 話して書く」→ 録音（webm）を Gemini で清書して本文に足す（`ai/useVoiceWriter.ts`、最長10分）。録音は文章に入るまで端末の `MymeVoices` に残す（`infrastructure/voiceKeep.ts`）
    - AIに聞く：検索の「AIに聞く ›」は、入れた言葉を持って下の「AIに聞く」の画面を開くだけ
    - 単語帳（`ai/WordBook.tsx`。設定には入口の1行だけ、押すと1ページで開いて表＝書き方｜よみ。足す・消す・しぼりこむ・行を押して直す。家族の行はよみを足すと同じ書き方の言葉として保存）：声で日記と日記に聞くの指示に毎回入れる言葉（「漢字（よみ）」）。家族の一覧の名前は自動で入る。「過去の日記から作る」で日記を6万字ずつ Gemini に読ませ、人名・呼び名・地名・店などを読みつきで集め、日記に2回以上出るものを多い順に最大200個（`buildWordBook`）。保存は `settings/geminiWords`（コードには名前を入れない）
    - 文体（`ai/StyleBook.tsx`、単語帳の下）：声で日記を本人の書き方に寄せる。「過去の日記から作る」で最近の日記40件ほど（60〜400字）を Gemini に読ませて書き方の説明書（箇条書き15行以内、内容は書かない）を作り、見本は実際の日記を5件選ぶ（`buildStyle`）。声で日記の指示に毎回添える。説明書は直せる、見本は外せる。保存は `settings/geminiStyle`
    - やること候補：日記を保存したとき（直近3日の日記で文章が変わったら）Gemini がこれからやることを抜き出し、日々に「日記から「やること」候補」→「足す」でやることへ（端末に控える `myme.todoSuggest`）
- アイコン長押しのメニュー（`public/app.webmanifest` の shortcuts）：「話して日記」`/?new=voice#/hibi`（今日の日記を開いてすぐ録音）・「日記を書く」`/?new=diary#/hibi`・「やることを足す」`/?new=todo`。`navigation.ts` が起動時に ?new を読んで setNewIntent し、アドレスから消す（2026-12-20）。日々は日記を読み終わってから今日の日記を開く（あればその日記、声は末尾に足す。無ければ新規）。読み込み前に開くと空の新規になる不具合があった（v2.11 で直した）
  - 日記の中身は本人のクラウドだけ。テストの見本は作りもの
- **これから＝家族の流れる年表**（2026-12-20 作り直し、`KorekaraSection.tsx`・`src/components/korekara/Lifeline.tsx`、組み立ては `src/domain/lifeline.ts`＋`future.ts`）：1年＝1段を縦に並べる（同日に横スワイプ→縦、本人の指定。今年から20年＋置いたものの年まで、最後に「いつか」。段は年齢の点・学年・節目・やりたいことを短く、年を押すとその年の中身と「＋」が開く）。各列に家族の年齢・学年（`gradeIn`、4/2〜翌4/1生まれが同学年）と節目（`milestonesIn`：子どもは小中高入学・高校卒業・成人式、大人は30/40/50歳・還暦）を誕生日から自動。やりたいこと（`target`/`deadline`）・手紙（`openDate`）はその年の列、期限すぎは今年の列に赤で。開いた年の「＋」はその年の12/31を期限に足す（`BucketEditor` の `defaultDeadline`）。上に「次の節目」3つ（押すとその年へ流れて開く）。右下の＋は置かず、年ごとの右上の＋で足す。節目はその人の色の線画の旗＋左線＋薄い帯。やりたいことの印 ✧まだ／✦やっている／✓できた（`status`、開いた年で印を押すと切りかえ、できたものも残す）。家族の丸で絞ると、その人の行と関係するものだけ。年表（過去）と見分けるため、余白多め・明るめ・先の年ほど淡い。下から今までの「やりたいこと一覧」「手紙の一覧」。前の縦並び版は `keep/before-korekara-jibun`
- **じぶん＝質問に答えていく自分の説明書**（2026-12-20 夜に作り直し、`JibunSection.tsx`・`src/components/jibun/Boxes.tsx`（箱の中身）・`Sheets.tsx`（入力シート）、中身は `src/domain/selfQA.ts`、保存は設定 `selfQA`）：本人の声「好きに飛ぶけど正規の飛び方が分からない、親切じゃない」「好きなアーティストを集めて一覧で見たい」。入口1画面＝「ひと言でいうと」（`summarize`：答え・価値観・一覧だけ送る、1円未満。自分で書き直せる）＋4つの箱（`BOXES`：好きなもの・考え方・強みと弱み・取扱説明書）と答えた数。箱はこの画面の中で切りかえ（「‹ じぶん」か戻る）。箱の中は質問カード（`QUESTIONS`、id は変えない。1枚ずつ「保存して次へ」）、空欄は `draftAnswers`（日記を `sampleDiary` で8万字まで、約20円、押したときだけ）。好きなもの＝コレクション（`COLLECTION_CATS` ごとに名前を足すだけ、全部チップで一覧。前の好きなもの（好き）を `favoritesToCollection` で取り込める）。考え方＝価値観カード（`VALUE_WORDS` から大事な順に10個まで、↑↓で並べ替え）。前の記録（自己分析・前の好きなもの・真理図鑑・名言、12-20 昼の `selfBook`）は消さずに下の「前の記録」からだけ開く。戻し先：`keep/before-jibun-qa`（昼のテーマ別版）、`keep/before-korekara-jibun`（12-19版）
  - 2026-12-25（v2.65、本人の選択）：前の好き・苦手（favorites）は「好きなもの」の箱に、真理・名言（strategies）は「考え方」の箱に一緒に出す（`likedRows` が名前だけの一覧と1つに並べる）。**データは写さない・動かさない**。AIに渡すときだけ `allLiked` で合わせる（保存しない）。真理のシートは `strategy/useTruthSheets.tsx` を図鑑と共用。自己分析は「強みと弱み」の箱から。前の形は枝 keep/before-core-merge
- **インプットの1行**（**書く欄は 2026-12-26 に本人の希望で外した**。前に書いた記録・検索・CORE・AIへの受け渡しはそのまま。以下は当時の形。2026-12-20 夜、`src/domain/dailyInput.ts`、保存は設定 `dailyInputs` {日付: 1行}）：日々のからだ・調子の下。「、」区切りで作品ごと（`splitInput`）。じぶんのコレクションと照らして★（`matchCollection`）。調子（bodyRatings）と並べた集計 `inputStats`（いまいちの日・いい日・よく出る）をじぶんの好きなもの箱に出し、`statsHint` を下書き・まとめ・`prescribe`（効きそうなもの、1円未満）に渡す。AIに聞くときは `dayNote` で日記の本文に添える
- **日記の要約（索引）**（2026-12-20 夜、`src/domain/diaryIndex.ts`、保存は `users/{uid}/diaryIndex/{YYYY-MM}` の items、merge で書く。設定の表とは別）：1件ごとに s 要約・p 人・t 気持ち・f 初めて・h ハイライト・x 本文ハッシュ。保存のたびに1件だけ作り直して上書き（`HibiSection` の indexOne、本文か日付が変わったとき。過去の日付の日記もその日付で入る。別の月に動かしたら `removeDiaryIndex` で前の月から消す。本人と確認 12-20 夜）。過去分は設定の Gemini の `DiaryIndexRow`（費用の目安 `estimateIndexYen`、3並列、liteOnly で軽いモデルが使えなければ止める）。AIに聞くときは、要約が目次になる（無い日記は頭の60字）。軽いモデルは `gemini.ts` の `model: "lite"`（gemini-flash-lite-latest → 3.5 → 3.1 → 2.5 の flash-lite を順に試す）
- **月初の作戦会議**（2026-12-20 夜、`korekara/MonthPlanCard.tsx`、`src/domain/monthPlan.ts`、保存は設定 `monthPlan`）：これからの一番上。対象は10日までは今月・それより後は来月（`targetMonth`）。過去の同じ月の日記（要約優先、年40件まで、調子・インプット付き）＋その年の節目・3か月以内のやりたいこと・手紙＋やること を渡して見通し・気づき・提案。提案は「＋やること」「＋やりたいこと」で1タップ（入れたら added）。押したときだけ、5円くらい
- **読書記録の取り込み**（2026-12-20 夜、`ReadingImportCard.tsx`（設定）、`src/domain/readingLog.ts`、保存は `users/{uid}/readingLog/{本id}`＋設定 `readingLogMeta`。設定の表とは別）：本人の自作 igate244/reading-log は変えない。そちらの「JSON をエクスポート」（format: reading-log-backup）か Drive の「読書記録アプリ」/reading-log_latest.json を本人が選ぶ（MYMEの drive.file では向こうのファイルは読めないので手動）。読み終えた本・漫画だけ（`parseReadingBackup`：セッションの endDate、著者は role=author、感想400字・引用3つ、表紙なし）。取り込み直すと全部入れかえ。`finishedByDate` を日記の画面の「読了」行（HibiSection）・`mergeReading` でインプット集計・`dayNote` でAIに聞く・作戦会議（日記のない日の読了も過去の同じ月に足す）へ。じぶんの好きなもの箱に `topRated`（本・漫画別）、押すとコレクションに足す。`readingHint` を下書き・まとめ・効きそうなものに渡す
- **AIに聞く**（2026-12-26 作り直し、v2.79。本人「明細も入れて」「お金以外もだよ、このアプリ内のデータ全部のイメージで」「節約しつつ網羅的に」「日記とお金の面から色々答えてくれるのに期待している」）：入口はホームの下の帯1つ（下の「画面」）。質問と答えは `users/{uid}/selfAsk` に全部残す。土台は `ask/useAsk.ts` → `store/askRecords.ts`（全種類を読む）→ `domain/selfAsk.ts`
  - **記録の種類を足したら `domain/askSources.ts` に渡し方を1行書く**（忘れると `tests/askSources.test.ts` が落ちる。作りものの全種類は `tests/askFixture.ts`）。渡すなら `askRecords.ts`・`store/askRecords.ts`・`askDocs.ts` か `askOverview.ts` にも足す
  - 流れ：①軽いモデルに目次（日記は1日1行、ほかの記録は番号と題名、お金は項目と店の名前）を見せて、読む日・記録・期間・出来事の日にちを選ばせる（`parsePick`）②アプリで中身を集める（`gatherDiary`、`moneyAsk.ts`、`askDays.ts`、`askDocs.ts`。言葉の検索で当たったものも足す）③全種類の要約（`askOverview.ts`、AIは使わない）＋集めた中身を普通のモデル（熟考は上位モデル）に渡して答えさせる
  - 節約：量の上限は `selfAsk.ts` の `MAX`。目次は質問が変わっても同じ文にして、日付と質問は最後に置く（Gemini の暗黙のキャッシュの割引が当たりやすい。保証は無い）。料金表は `domain/aiPrice.ts`（Flash は 2026-12-31 まで半額）。目安は前に返ってきたモデル名（localStorage `myme.aiModels`）で出す
  - お金の決まり：合計・平均・去年との差はアプリで計算して渡す。AIが明細を選んで足したいときは `[[合計1]]` と書かせて `settleSums` が入れる。渡した記録に無い金額が答えにあれば断りを出す（`strangeAmounts`）。出費と収入は並べるだけ。数字は「資産」の画面と同じ（テストで `readYear` とくらべる）。口座のような長い数字・パスワード・細かい座標は消す（`noNumbers`・`hideSecrets`）
  - 答え方の決まり（`SYSTEM`）：先に答え、気づきを一言。重なっただけのことを原因のように言わない。使いすぎと責めない・頼まれていない節約の助言をしない。見つからないときは「見た範囲では」。答えの下に「見たもの」・足した合計・費用（`ask/AskNotes.tsx`）
  - 手紙は、質問に手紙の話が出たときだけ渡す（`asksLetters`。ふだんは何通あるかだけ）。写真と動画そのものは渡さない
  - 画面（`components/ask/`、v2.81。本人「もっとメインコンテンツとしてトップ画面に」「過去質問も出せるように」「個人のところにあるやつと完全に統合していい」→ 3案から「手もとで聞く」→「主張が強すぎ、もっと静かな自然な感じに」）：ホームの下のタブのすぐ上に固定の帯（`parts.tsx` の `AskDock`）。塗り・濃いボタン・境目の線は使わず、細い線の1行だけ。最後に聞いた質問の文はホームに出さない。右はしの時計で前の質問の一覧（`AskList`、言葉で探せる）。`AskHost` は App に1つで、`openAsk()` でどこからでも開く。検索の「AIに聞く ›」と `openAsk({to:"talk", words})` は言葉を欄に入れるだけで、聞くのは本人が押してから
  - 答えは吹き出しではなく、質問を見出しにした日記のページの形（`AskTurn`）。送る矢印は文字を入れたときだけ。質問の例は、まだ何も聞いていないときだけ。答えを待つ間に閉じても裏で続き、残る。10分のうちに開き直すと続きから
  - 続けて聞く（2026-12-26、v2.80。本人「AIは追加質問とかできないの？」）：前のやりとりは `askTalk.ts` の `talkText` が短くして（最後の4回まで）、選ぶ・答えるの両方に渡す。前に読んだ記録は `used` に控えて、話が続いていれば `carryPick` で今回選んだ分の後ろに足す（番号は変わるので種類・日付・題名で控える）。「じゃあ前の年は？」は軽いモデルが `full` に言い直す。聞き返し（`asking`・`choices`）は答えが大きく変わるときだけで、続けて2回はしない
  - 控えは1問1件のまま、続けたものは `talk`（最初の質問の id）が同じ。`talksOf` でまとめる。`talk` の無い前の控えは1問の会話として開ける
  - 手紙を渡して答えたもの（`letters`）は、手紙の話が続いている間だけ渡す。控え（`pastAsks`）に残った手紙の話も `askDocs.ts` で手紙と同じ扱い
  - `gemini.ts` は `store: false` で送る（Google 側に質問と答えの控えを残さない）
  - 戻し先：`keep/before-ask-all`（v2.78）、`keep/before-ask-home`（v2.80、ホームに置く前）
- **ドライブの自動つなぎ直し**（2026-12-20、`DriveAutoReconnect.tsx`、App に常駐）：アップ待ちがあって切れていたら、開いた・前に戻った・待ちが増えたときに `trySilent`（prompt none）。切れる5分前にも取り直す。取れなければ次に画面を触ったとき（pointerup）に `signIn`（触った流れでないとポップアップが出せないため。前に戻るごとに1回）。一度つないだ人だけ（`myme.driveLinked`）。トークンは sessionStorage→localStorage に変更（閉じても1時間以内は使える）
- **設定**（`SettingsSection.tsx`、年表の右上）：記録の保存先、ドライブのバックアップ、ファイル書き出し・読み込み、ログアウト
- アドレス：ホーム・`#/todo`・`#/hibi`・`#/money`・`#/timeline`・`#/jibun`・`#/jibun/strategy`・`#/korekara`・`#/korekara/legacy`・`#/body`・`#/settings`（`src/views.ts`。前の `#/kiroku`・`#/strategy` なども新しい場所で開く）
- 戻すとき：作り直し前の公開版は GitHub の枝 `keep/before-redesign`、日記を入れる前は `keep/before-diary`。main をそこへ戻して push すれば前の見た目で公開される。足した項目（people・target・forPeople・openDate・selfReviewedAt・todos・diaryMonths）は前の版では無視されるだけで、記録は壊れない
- `src/components/*Section.tsx` 各画面
  - ライフログ（YearlyGoals）・子どもの記録（Growth）・やりたいこと（BucketList）・真理図鑑（Strategy）・名言（Quote）・遺すもの（Legacy）・自分（Profile：プロフィール、ドライブのバックアップ、ファイル書き出し／読み込み）
  - **真理図鑑**（旧・指針。2026年10月21日に作り直し）：人生で見つけた真理を集めて育てる図鑑。`StrategySection.tsx` と `src/components/strategy/`
    - 内部名（`strategies` 表・`StrategySection`・view `"strategy"`）は旧データ・バックアップ互換のため変えていない
    - 真理＝ kind "lesson"（一言）か "definition"（「〇〇とは」。detail が空なら「まだ見つけてない真理」）。名言は kind "quote" で別セクション
    - 分野 `fields`（複数可。分野の一覧は自分で編集でき appSettings の `truthFields`、初期は `DEFAULT_TRUTH_FIELDS`。id は変えない）・出どころ `origin`・見つけた日 `foundDate`・きっかけのライフログ `lifeLogId`。旧データの分野は `INITIAL_FIELDS`（題名を数字にして引く。題名は本人の記録なので公開のコードに書かない）、1つだけだった頃の `field` も読む
    - 「また実感した」は `notes`。確かさ＝1＋notes の数。番号 No.xxx は見つけた日順
    - ホームの「今日の真理」は日付ごとに同じ1つ（`pickOfTheDay`）
    - 一時期あった「気持ちから開く」入口は外した。`emotions`・`moodLogs`・`appSettings.customEmotions` はデータとして残してある（消さない）
  - 人物名鑑は「人間図鑑」アプリ、カウンターは「KEEP」アプリに独立したので画面から外した。**データ（DB の表・バックアップ）は残してある**
- **からだ**（2026-11-14）：スマートバンドの記録を見る画面。`BodySection.tsx`（読み込みと切り替え）と `body/`（今日 TodayPage・推移 TrendPage・折れ線の部品 lines・分析 AnalysisPage・共通 metrics と charts）、データの形と変換は `src/domain/body.ts`、読み込みは `src/infrastructure/bodyRemote.ts`
  - 元データは Firestore の `users/{uid}/health/{YYYY-MM-DD}`（中継アプリが書く）。**端末内 DB・バックアップには入れない**。見るたびに Firestore SDK（gstatic から動的 import）で読み、localStorage（`myme.bodyDays`）に控える
  - 中継アプリは `android/`（Kotlin・ヘルスコネクト読み取り）。`.github/workflows/android.yml` が APK をビルドして Releases の `relay-latest` に置く。フィールドの形を変えるときは `HealthReader.kt` の `toFields()` と `body.ts` の `normalizeBodyDay()` を両方直す
  - 連携コードは自分のアカウントの鍵。ログや画面に残さない
  - **ホーム画面に置くウィジェット**（中継アプリ1.6、2026-12-26 本人「日記だけの省スペースのやつ」）：`DiaryWidget.kt`。高さ1段で、押すと `/?new=diary#/hibi`、横に「話す」（`voice`）と「写真」（`photo`）。狭いと「書く」だけ。ただの入口で、記録は読まず、中身も「今日書いたか」も出さない（本人が全部入りの案をやめた。読みに行くと30分以上おくれるので印も付けていない）
    - 入れてある MYME（`org.chromium.webapk.…`）を直接開き、無ければブラウザ。「写真」は、押す前の画面からは選ぶ画面を出せない（ブラウザの決まり）ので、書く画面の上に「写真・動画を選ぶ」を出す
  - 消費カロリーは中継アプリ1.3から。画面に出すのは「活動中の消費カロリー」（`kcalActive`）、総消費（`kcalTotal`）は補足に小さく出す。
  - **その日の体調（3段階：良・並・悪。v3.2 までの名前は「調子」で、いい・ふつう・いまいち。中の数字 3・2・1 は同じ）**は自分で付ける記録。自動の点の「コンディション」と名前を混ぜない。`users/{uid}/bodyRatings/{YYYY-MM-DD}` の `rating`（1〜3、`scale: 3` 付き。scale が無い古い記録は5段階なので `migrateOldRating` で 1・2→1、3→2、4・5→3 に読み替える）。中継アプリは health のドキュメントを丸ごと上書きするので、体調は health に混ぜず別コレクションに置いている。端末内 DB・ドライブのバックアップには入っていない
  - **部屋の温湿度**（SwitchBot ハブ2、中継アプリ1.4〜）：中継アプリが SwitchBot 公式 API（v1.1、トークン＋シークレットは端末内のみ）で30分おきに「いまの値」を読み、`users/{uid}/room/{YYYY-MM-DD}` の文字列 `s`（`分,気温,湿度;…`、分＝エポックからの分）に足していく。API に履歴は無いので、貯め始めた日から。過去分は SwitchBot アプリの履歴CSV（30分おき、1年分）を、からだの「バンド連携」欄のボタンで取り込む（`importRoomSamples`、同じ分は重ねない）。睡眠の時間帯（`sleepStartMs`〜`sleepEndMs`）の平均を今日の睡眠と、推移の室温・湿度に出す。1日全体の心拍は画面から外した（`hrMin/Avg/Max` は残す）。Mi Fitness は心拍を主に睡眠中だけヘルスコネクトに書くので、睡眠の時間帯の心拍（`hrSleepAvg/Min`、中継アプリ1.4.1〜）を今日の睡眠と、推移の心拍に出す。心拍変動・呼吸数は Mi Fitness がヘルスコネクトに書かないので取れていない（Gadgetbridge は Band 11 対応が未確認）
  - 日の一覧は、届いている記録の先頭に「今日までの空の日」を足してある（`withEmptyDaysUpTo`、最大7日）。バンドの記録は中継アプリが送った日しか無いので、足さないと今日の記録が届くまで今日の体調を付けられない。記録が1件も無いときは足さない
  - **タブは「今日」「推移」「分析」の3つだけ**（v2.96、2026-12-27 本人「からだのところはあちこちに散らばっていてデザインは微妙」→ 絵を見て「この形で公開」）。2段目のタブは作らない。何かを足すときも、この3つのどこかに入れる。戻し先 `keep/before-tidy`（v2.95。棒グラフの週・項目ごとのページ・ホームの2つのチャートはここにある）
    - **今日**（`TodayPage`）：体調 → 睡眠（点。「くわしく」で点の内訳・目標の時刻・一晩の流れ・部屋）→ スマホ（「くわしく」でよく使ったアプリ）→ 活動。‹ › か横に払うと前の日。いちばん古い日で ‹ を押すと、読み込み範囲を180日広げる。バンド連携はいちばん下に畳む
    - **推移**（`TrendPage`）：週・月・年を同じなめらかな線で（`body/Curve.tsx`、計算 `src/domain/curve.ts`。記録より上や下にふくらまない曲線）。睡眠の点・睡眠（目標の線）・スマホ・体調を同じ日付で上下に並べ、ほかの項目は下のボタンで1つだけ足す（`metrics.tsx` の `METRICS`）。記録の無い日は線を切る（`lineRuns`）。途中までの今日のスマホは中の抜けた点で、線にも平均にも入れない。押す・なぞると下にその日の数字が出て、それを押すとその日（年はその月）が開く
    - **年**は1点＝1週間の平均、52週（`src/domain/year.ts`）。記録が3日より少ない週は点を出さない（本人「年のトレンドも欲しい、棒より折れ線」）
    - 月はカレンダーにしない（v2.93、本人「カレンダーはパット見わからんな」。カレンダーは `keep/before-month-lines` にある）
    - 分析の計算は `body.ts` のテスト済みの純粋関数。「その夜の睡眠」は翌朝の記録（`groupStats`）。比べる組が3日未満のうちは数字を出さない（偶然の差を見せない）。文は「因果ではなく目安」の言い方にする。室温と睡眠の比較（`RoomLink`）は「くわしい数字」の中
  - 今日の睡眠の「一晩の流れ」（`src/components/body/SleepTimeline.tsx`）：眠りの段階（覚醒・レム・浅い・深い）を段階ごとに色分けした4本の帯＋同じ時間軸で心拍・血中酸素・室温・湿度の折れ線。元データは health ドキュメントの `stages`（JSON `[{g:0〜3,s,e}]`、g＝0覚醒/1レム/2浅い/3深い）、`hrSeries`（10分ごとの平均 `ms,bpm;…`）、`spo2Series`、室温・湿度は room の記録（中継アプリ1.5〜）
  - **睡眠の点**（v2.85、2026-12-27 本人と決めた配点。`src/domain/sleepScore.ts`）：100点＝時間40・寝る時刻25・途中で起きた20・心拍15。**配点は `SLEEP_SCORE` の表だけ**を直す（保存はせず毎回計算するので、直すと前の日の点も変わる）。2〜3週間使って、調子（bodyRatings）と合うように直す約束
    - 寝る時刻は目標（設定 `sleepGoal` = `{bed: "22:00"}`、内訳のカードで変える）とくらべる。早い日は減らさない（v2.87、本人「寝る時間がおかしい、設定できるように、目標は22:00」。前は14日の平均とのずれで、早く寝た日も減っていた）。目標を変えると前の日の点も全部変わる。戻し先 `keep/before-sleep-goal`（v2.86）
    - 心拍の「いつも」は当日を入れない平均（前の28日で7晩以上）。だから見せる日数より `SLEEP_SCORE_BACK_DAYS`（28日）余分に読む。足りないまま計算すると、範囲を広げたときに点が変わってしまう
    - 減り方は v2.88 でゆるめた（本人「結構厳しい」）。前の線は `keep/before-sleep-easier`（v2.87）
    - 欠けた項目は0点にせず、残りの割合で出す（取れた点÷残りの満点。残りの満点が60未満なら合計は出さない）。カードには割り算の元の数字を出す（v2.88、本人「測定できてないときは割合計算に」）。睡眠の記録が無い日・昼寝だけの日は出さない。深い睡眠は点に入れない
    - **内訳は輪**（v2.97、2026-12-27 本人「点の内訳はもっと視覚的な見せ方あるんじゃない？」→ 3案から「案1」。`body/SleepScoreCard.tsx`、角度は `src/domain/scoreRing.ts`）：区切りの長さ＝配点、色＝取れた点、暗い所＝減った分、点線＝計算に入れない項目。4つの色は見分けにくい人がいるので、輪と右の並びに同じ1文字の印（時・寝・途・心）を必ず入れる。合計は輪のまん中に出すので、開いている間は上の睡眠の欄の点を隠す。戻し先 `keep/before-ring`（v2.96）
    - `nightOf`：夜中に起きて記録が2つに切れた間も「途中で起きた」に足す。朝の短い二度寝は数えない。昼寝した日の心拍は夜の分だけで出し直す
    - 出る所：からだの今日（内訳 `body/SleepScoreCard.tsx`）と推移・AIに渡す日ごとの表。ホームと日記には出さない（v3.1、点を1つにした）。推移の線は睡眠の長さの目標（`dayGoals`）で、配点とは別物
    - 戻し先：`keep/before-sleep-score`（v2.84）
  - **コンディション・体調・一日**（v2.98、2026-12-27 本人と決めた形）：押すのは「体調」（良・並・悪）と「一日」（その日の総評、1〜4）の2つ。自動で出るのが「コンディション」の点。3つの名前を混ぜない。v3.1 で体調を無くして一日に一本化したのは取り違えで（本人は同じ場所に並べたかった）、v3.2 で戻した。戻し先 `keep/before-day-row`＝v3.1、`keep/before-day-marks`＝v3.0
    - **コンディション**（`src/domain/condition.ts`、配点は `CONDITION` の表だけ）：100点＝体調40（良40・並25・悪10）・睡眠40（睡眠の点×0.4）・スマホ20。体調を付けた日だけ。出す所はホームとからだだけ（日記には出さない）。保存はせず毎回計算。スマホは「むだ」に分けたアプリの時間が、1日の目標（下の `dayGoals`）までは満点、2時間超えると0点（v3.7までは、前の28日の平均とくらべていた）。途中の日は18時すぎまで届いてから入れて `open` の印（グラフは中の抜けた印）。欠けた項目は残りの割合、残りの満点が60未満（体調だけ）なら点なし
    - **むだ・数えない・まだ分からない**（v3.10、2026-12-27 本人「単にスマホがダメなのではなく、無駄なスマホ操作がだめ」→ 絵を見て「おすすめで入れよう」。`src/domain/appKind.ts`、画面 `body/AppKinds.tsx`）：目標・ホームの輪（名前は「むだ時間」）・スマホの20点は、「むだ」に分けたアプリの時間だけ。はじめはアプリ名の一覧（`AUTO`。名前がぴったり同じ時だけ。部分一致は「X」などを取り違えるのでしない）で自動、本人が選んだもの（設定 `phoneSkip` = `{apps: 数えない, waste: むだ}`）がいつも勝つ。どちらにも無いアプリは数えずに「どっち？」と出す。名前の届かない分（スマホの部品と、長い順で11個目から）は「そのほか」で数えない。使用時間の合計・推移・7日の平均は、全部の時間のまま。**本人の実際のアプリの一覧はリポジトリに書かない。** 戻し先 `keep/before-waste`（v3.9）
    - **睡眠の長さとスマホの目標**（v3.8、2026-12-27 本人「睡眠もスマホも目標を入れよう」「それで円グラフは作ろう」「睡眠は7:30、スマホは平日3:00,土日は5:00とかにしよう」。`src/domain/dayGoals.ts`、設定 `dayGoals` = `{sleepMin, phoneMin, phoneOffMin}` 分）：曜日だけで分け、祝日は平日。使う所は、ホームの小さい輪の1周・スマホの20点（その日の曜日の目標）・推移と分析の睡眠の線と「7:30以上の日」と連続・AIに渡す表。変えるのは、からだの今日（睡眠は「くわしく」の寝る時刻の目標の下、スマホはスマホの「くわしく」。`body/GoalStep.tsx`、15分ずつ）。睡眠の点の「時間」の配点（7:30で満点。本人「ちょうどいい」）は、目標を変えても動かない。戻し先 `keep/before-goals`（v3.7）
    - **今日の一日**：設定 `dayMarks` = `{"YYYY-MM-DD": 1〜4、消した日は0}`（`src/domain/dayRating.ts`）。本人「中立の日はないはずなので四段階」。前の5段階の記録は書きかえず、読むときに合わせる：
      - 5段階（設定 `dayRatings`）：5→4、4→3（本人の言葉）、2・1はそのまま。まん中の3は寄せずに「前の付け方で 3 / 5」と出して押し直してもらう（`mergeDayMarks`・`middleDays`）
    - 見る所：ホームの輪（`MoodPanel`、押すとからだのその日）、からだの今日（`ConditionCard`。輪は睡眠の点と共通の `ScoreRing.tsx`）、推移の月（`DayMonth.tsx`、v3.4：後ろに一日のうすい棒（全部同じ濃さ。本人「棒のグラデーションなくていい」）、前にコンディションの線1本。棒の4と点の100が同じ高さ、選んだ日は棒が明るい。本人「重ねるのは見にくいのと、線がおしゃれじゃない」「薄い棒グラフ4段階と折れ線ならあまりごっちゃにならないんじゃない？」→ 絵を見て「この形で公開」。戻し先 `keep/before-month-graph`＝v3.3）。週と年には出さない（体調の線がある）
    - 歩数は画面のどこにも出さない（v2.100、本人「からだの歩数いらん」）：日記のからだの行・今日・推移・分析から外した。取り込みと保存、AIに聞くの記録には残している。
    - 月の下の「3・4の日にあったこと」：その月に10日分、3・4の日と1・2の日が3日ずつたまってから。家族は日記の文に名前が出た日だけ（`familyWords`。写真には誰が写っているかの記録が無い）、ToDoは済んだ日、本は読み終えた日（漫画も）。因果は言わない
  - **スマホの使用時間**（v2.89・中継アプリ1.7、2026-12-27 本人「スマホ使用時間は取得できん？所謂スクリーンタイム」→「作る」）：1日の合計・よく使ったアプリ・寝る前1時間の3つ
    - 端末側：`PhoneUsage.kt`（計算だけ。Android の部品は使わない）と `PhoneSync.kt`（標準の `UsageStatsManager.queryEvents` を読んで送る）。からだとは別に動き、「使用状況へのアクセス」の許可が無ければ何もしない。からだの結果にも影響しない
    - 置き場所：`users/{uid}/phone/{YYYY-MM-DD}` の `totalSec`・`untilMs`（どこまでの分か）・`apps`（JSON `[{n:名前,s:秒}]`、1分以上を10個まで）・`bedSec`・`bedAtMs`（使った寝た時刻）。渡した項目だけ書く（`mergeDocs`）。読むのは `src/domain/phone.ts`。**使った時刻の並び・見た内容・通知は送らない**（本人との約束：アプリ名と時間だけ）
    - 数え方：画面が点いていて、アプリの画面が前に出ている間。ホーム画面と、画面を消して音だけの間は数えない。日の区切りは0時。毎回14日前まで計算し直すが、スマホは古い出来事から消していくので、いちばん古い出来事より前にかかる日は送らない（欠けた数字で上書きしない）
    - 寝る前1時間は、その夜の睡眠の記録の寝た時刻（からだを送るときに `Pairing.saveSleepStarts` で控える）からさかのぼる。起きた日に入る。点の内訳の下に出すだけで、点には入れない
    - 出す所は、ホームの体調の下・からだの今日と推移・AIに渡す表。**責める言葉は付けない。** 1日の目標は本人の希望で付けた（それまでは目標も判定も無し）。目標とくらべるのは、ホームの輪とコンディションの内訳だけで、推移と分析のスマホには線も判定も出さない。分析には、寝る前1時間と7日の平均だけ（v2.94）。戻し先 `keep/before-phone`（v2.88）
    - 許可のあとに届かなかった（12/27 本人「出てない」）→ v2.90 で、からだは前に戻ってきたら読み直す（10秒あけて）
  - **「分析」の並び**（計算 `src/domain/analysis.ts`、画面 `body/AnalysisCards.tsx`）：体調の差（30日、3日分以上の体調だけ）→ この7日の平均（スマホ込み）→ オンの日とオフの日 →「くわしい数字」（閉じてある）。因果は言い切らない
    - いちばん上にあった「今夜の一手」と「今週の目標」は v3.9 で外した（2026-12-27 本人「分析の今夜の一手は不要」）。もう出さない。戻し先 `keep/before-no-tonight`（v3.8）
  - 記録は Firestore にずっと残す（期限なし）。画面は直近90日を読み、「さらに前を見る」で180日ずつ遡る。端末の控え（localStorage）は直近120日だけ。中継アプリは通常14日分を再送し、history 許可（v1.2〜）があれば初回だけ過去1年分を送る
- **好きなもの**（2026-12-19）：好きな漫画・アニメ・アーティスト・芸人・映画など（嫌いなものも）を書き溜めて見つめ直す画面。`FavoritesSection.tsx` と `src/components/favorites/`、集計は `src/domain/favorites.ts`（テスト済みの純粋関数）
  - データは端末内 DB の `favorites` 表（db v5 で追加）。1件＝ジャンル `genreId`・好き／嫌い `feeling`・どれくらい `level`（1〜3）・惹かれる／引っかかるポイント `points`（短い言葉の配列）・理由 `reason`・いつから `since`・メモ
  - ジャンルの一覧は appSettings の `favoriteGenres`（初期は `DEFAULT_FAVORITE_GENRES`：漫画・アニメ・アーティスト・芸人・映画。id は変えない）。消したジャンルのものは「その他」に出す（データは消さない）
  - 「見つめ直す」タブ：好き嫌いの数とジャンルごとの内訳 → 好き／嫌いに共通するポイント（ジャンルをまたいで集計）→ 好きにも嫌いにも出てくるポイント → 理由を並べて読む → 今日の問いと気づきのメモ（appSettings の `favoriteInsights`）
  - バックアップには `favorites`・`favoriteGenres`・`favoriteInsights` として入る。これより古いバックアップを読んだときは今の好きなものを消さずに残す
- アイコン：`scripts/make-icons.py`（Pillow、手元用）で `public/icons/` を作る。2026-12-19 に作り直し（暗い丸＋ひと回りしかけの線と点）
  - 2026-12 時点、オーナーの端末には旧 MYME のときにインストールした「Myme-L」（Vite の初期アイコン）が残っていた。今の manifest は id が違うので Chrome は自動で更新しない。Chrome から入れ直してもらう（データは同じアドレスなのでそのまま）
- `src/components/uiStyles.ts` 色・面・共通スタイル（使い方は「見た目の決まり」）
- `src/domain/` データの形（models.ts）と保存の窓口（LifeStore.ts）
- `src/infrastructure/` IndexedDB（Dexie）実装、Google ドライブ（drive.file、`MYME_Backup` フォルダ、30世代）、Firebase Auth の読み込み
  - ドライブのトークンは sessionStorage なので、アプリを閉じると切れる。連携の目印と最後の保存時刻を localStorage（`myme.driveLinked` / `myme.lastBackupAt`）に残し、切れていたらホームに「バックアップが止まってる・再開する」を出す
- `src/config.ts` 公開して問題ない設定値（Firebase ウェブ設定、OAuth クライアント ID）
- `build.mjs` esbuild でビルド→ `dist/`、`src/sw.template.js` から sw.js を生成（オフライン対応。返事が2.5秒来なければ控えで開く）。新しい版への切り替えは `infrastructure/appUpdate.ts`（5分以上裏に置いて戻ったとき、書きかけが無ければ開き直す。いつも出ている入力欄で、打った分をその場で控えているものには `data-kept` を付ける。付けないと「書きかけ」とみなして切り替わらない）
- `.github/workflows/deploy.yml` main への push で test→build→Firebase Hosting（https://myme-c829c.web.app）に公開

## 確認方法
```
npm install
npm test
npm run dev   # http://localhost:5173/?demo
```

## 要件・今後
`docs/requirements.md` が最新の要件。方針変更があったらそこも更新する。

## 改訂履歴（2026-12-20〜）
- `src/changelog.ts` に新しい順で書く（設定の「改訂履歴」と、設定の一番下の版番号に出る）。変更を公開したら1行足し、まとまった変更ごとに 2.x を1つ上げて package.json の version も合わせる。

## キーボードと全画面の入力画面（2026-12-20 夜、v2.27）
- `index.html` の viewport に `interactive-widget=resizes-content`。Android Chrome ではキーボードで画面（innerHeight）ごと縮むので、`position: fixed; inset: 0` の入力画面は何もしなくても追従し、閉じると戻る（以前は visualViewport で高さを付けていて、戻るでキーボードを閉じると縮んだまま残った）。
- `useKeyboardViewport` は iPhone などの保険。入力欄にフォーカスがあるときだけ効き、300ms ごとに測り直す。
- `useKeyboardClass`（App で呼ぶ）がキーボードの間 `<html class="kb-open">` を付け、`.hide-on-kb`（下のタブ・＋ボタン）を隠す。

## 「今日」の日付（2026-12-21、v2.29）
- `useToday`（`src/hooks/useToday.ts`）：端末の時計で今日を出し、アプリに戻ったとき・1分ごとに測り直す。開いたまま夜を越すと日記が昨日のまま開いた不具合の直し。日記（HibiSection）は日をまたいだら今日へ、10分以上裏に置いて戻ったら（書いている最中でなければ）今日へ戻す。ToDo も useToday。
- 日付の横にいつも「今日」ボタン。
- マニフェストに `launch_handler: navigate-existing`（長押しメニューから開いたとき、開いているアプリにも ?new= を届ける）。
- 日付は toISOString で作らない（日本時間の朝9時前は前の日になる）。

## タブの名前（2026-12-21、v2.29〜2.30、本人の指定）
- 名前は VISION・CORE が英語の大文字、日記は日本語（v2.31）。「日々」→日記、「これから」→VISION、「じぶん」→CORE。中身とコードの名前（HibiSection・KorekaraSection・JibunSection、#/hibi・#/korekara・#/jibun）はそのまま。

## 単語帳の意味（2026-12-21、v2.32）
- 単語帳（`ai/WordBook.tsx`）は「書き方（よみ）：意味」の文字で保存（`parseWord`/`formatWord`、読み・意味はなくてもいい。前の形もそのまま読める）。`wordsHint` は意味があるとき1行ずつ「・言葉（よみ）：意味」で渡し、意味は日記に書き足さないよう指示。
- 「意味をAIで埋める」：`guessWordMeanings`（軽いモデル、40語ずつ、日記での出てくるところ3か所＋家族の続柄から15字以内）。空の欄だけ埋める。家族の自動の名前は意味つきで単語帳に保存される。

## COREの見直し（2026-12-21、v2.33、本人の指定）
- `jibun/ReviewPage.tsx`：今の答え（mine、無ければAI下書き）を全部入れて開く → 直したところだけ自分の答えに（`applyReview`、触らなかったAI下書きは下書きのまま）→ 日付つきで `SelfQA.history` に残す（`takeSnapshot`、同じ日は入れかえ）。理由（`reason`）は必須。いつでも見直せる（COREの入口のカード）。
- ToDo：本人の誕生日（プロフィール）の前の日に毎年くり返す「COREの見直し」（`coreReviewTodo`、`link: "coreReview"`）を TodoSection が一度だけ足す（`SelfQA.reviewTodoAdded`。消したら足し直さない）。「開く ›」→ `setNewIntent("coreReview")` → CORE で見直しが開き、理由は「定期更新」入り。

## 人と関係性（2026-12-21、v2.34、本人の指定：図鑑を丸ごとは入れない・タブは増やさない）
- `src/domain/people.ts`：人間図鑑（igate244/ningen-zukan、MYME からは変えない）のバックアップ（ドライブの ningen-zukan-data.json か書き出し）を `parseZukanBackup` で読む。入れるのは名前・よみ・呼び名・下の名前・誕生日・命日・区分（家族/仕事/友人）・所属・グループ名・自分との関係・人どうしの関係だけ（連絡先・メモ・ログ・写真は入れない）。保存は settings/people（`getPeople`/`savePeople`）。取り込み直しは `mergePeople`（id、無ければ同じ名前でまとめ、MYMEで直した項目を残す）。生まれた年が分からない人は `birthMd`（MM-DD）。誕生日は `birthFrom`（図鑑から入れた値の印）と同じ間だけ図鑑の直しについていく。日付を読むときは `birthdayOf` を使う。読み取る項目を増やしたら `linked/linkedImport.ts` の `READ_AS` を上げる（ファイルの更新がなくても1回だけ読み直す）。
- 日記の名前：`findPeople`（名前・呼び名・2文字以上の下の名前・1文字の下の名前は「〜ちゃん/くん/さん」だけ・自分で足した別の呼び方 aliases）。同じ呼び方の人が何人かいれば `people/PersonHost.tsx` の「どっちの〇〇？」→ `picks["日記id|呼び方"]` に覚える。
- `people/PersonHost.tsx`（App に1つ）：人のページ・一覧・どっち。`openPerson()` で開く。人のページから日記へは `setHibiDate`（日記の画面が開いていれば `onHibiJump` でその日へ）。
- 単語帳（useGeminiWords.all）に `peopleWords`、AIに聞くときの資料に `peopleContext`（名前が出てくる人だけ）。検索に区分のしぼり込み、日記の画面にその日が誕生日の人。

## 読書記録・人間図鑑のワンクリック取り込み（2026-12-21、v2.35）
- 権限は drive.file のまま。`infrastructure/drivePicker.ts`（Google Picker、appId＝OAuth クライアントのプロジェクト番号、developer key なし）で本人が一度ファイルを選ぶと、そのファイルが MYME から読めるようになる。id を settings/driveLink_reading・driveLink_zukan に保存（`DriveLink`）。
- どちらのアプリも同じファイルを上書き（id 不変：reading-log_latest.json、ningen-zukan-data.json）なので、覚えた id を読めばいつも最新。`linked/linkedImport.ts` の `importLinked`：modifiedTime が前回と同じなら読まない。
- `LinkedAutoImport`（App）：開いたとき・戻ったとき（30分あける）、画面を出さずにトークンが取れれば自動で取り込む。設定の `DriveLinkRow` に「最新を取り込む」「選び直す」。Picker が開けないときは端末のファイルから選ぶ（前のまま）。

## 声で日記とToDoの振り分け（2026-12-21、v2.36）
- `voiceToDiaryAndTodos`（aiDiary.ts）：今までの声で日記の指示に「ToDoに入れて」の部分を todos に分ける指示を足し、JSON（diary, todos[title, due, repeat]）で1回で返させる。今日の日付と曜日を渡して「明日」「金曜」を日付に。`parseVoiceSplit` は JSON でなければ全部日記。
- `ai/VoiceTodoPanel.tsx`：日記の書く画面で「ToDoにも入れる？」を出し、確かめてから入れる（useTodos の読み込みを待ってから足す：読み込み前に足すと今のToDoが消えるため）。

## 同じ日に日記を2つ作らない（2026-12-21、v2.38）
- HibiSection の保存：新しい日記（entry なし）か、日付を動かした日記は、その日の一番古い日記に `mergeIntoDay`（domain/diary.ts）で足す。動かした方は消し、要約も消す。10年日記から取り込んだ1日複数の日記はそのまま（取り込み直しで二重にならないよう、まとめない）。
- 右下の✎はその日の日記があればどの日でも開く。年表の上の3つは v2.37 で外した。

## 日記の要約 v2（2026-12-22、v2.42、本人の指定：字数は内容に合わせて、取りこぼさない）
- `diaryIndex.ts`：s は長さ自由（長い日記は話題を全部、800字まで保存）、k（手がかりの言葉）、v＝INDEX_VERSION(2)。本文は 8000 字まで読む（前は 1500）。60字以下は `localIndexItem`（本文そのまま、AIなし）。
- `needsIndex`：150字以上で v<2 の要約は作り直し対象。設定の DiaryIndexRow に「要約を全部作り直す」（本文は触らない、押したときだけ、目安の円を確認）。

## バックアップの世代（v2.43）
- 残し方は src/domain/backupRetention.ts の staleBackups：直近24時間は全部、7日までは1日1つ（その日の最新）、それより前は1か月に1つ（その月の最新、上限なし）、名前に Manual が付く手動分は新しい10個を必ず残す。
- GoogleDriveService.pruneBackups はアップロード後にこれで消す。一覧はページをたどって全部取る（取りきれないときは例外になり、消さない）。
- 戻すのは useDriveSync.restoreFrom(file)。設定の「前のバックアップを選んで戻す」で日付を選ぶ。バックアップは文字のデータだけ（写真・動画はドライブに元からある）。

## 年表の詰め（v2.44）
- KirokuSection の年表カードは小さめ（日付・だれ・印を1行目、タイトル0.86rem、くわしくは1行）。
- 「何を残す？」（WriteButton）は「出来事・成長」1つ（intent life）。成長は EntryEditor の切り替えで書く。子どもで絞っているときは openNew が成長から開く。intent "growth" は型に残っているが選択肢からは外した。

## 日記から年表へ（v2.45）
- 日記のカード（今日の分・この日の過去）の「年表に残す ›」→ hibi/ToTimelineSheet.tsx。Gemini キーがあるときだけ出る。
- aiDiary.timelineCandidates が日記1件から話題ごとに広めに最大10件の候補（kind life/growth、date、title、detail、people、childId、tags）を出す。家族の id と役割を渡し、家族にない id・子どもでない成長・知らない印ははじく。
- 流れ：候補を選ぶ（1件だけなら最初から選択）→ 確認画面で直す → 「年表に登録」。出来事は addLifeLog、成長は saveGrowthLog（content = 見出し＋改行＋くわしく）。
- 年表の印で絞る（v2.46）：KirokuSection の TAG_FILTERS（出来事の印＋成長の印、その他は最後）を家族の列の下に横並び。tagFilter は1つだけ、もう一度押すと外れる。家族の絞り込みと掛け合わせ。前の「分岐点」ボタン（探すの中）はこれに置き換え。

## VISION の落ち着いた見た目（v2.48）
- korekara/Lifeline.tsx：人の色を使わない落ち着いた見た目（PersonRow は丸40pxの中に名前2文字。VISION は calm）。時間の線つきの形（v2.57）だけを残し、その前の形は v2.64 で外した（見たいときは git の履歴）。

## 作戦会議の場所・年表100歳（v2.50）
- 作戦会議は KorekaraSection の見出し右端のボタン → モーダルで MonthPlanCard。目立つ（ACCENT塗り）のは targetMonth の分をまだ回していない かつ 1〜10日 or 25日〜。Gemini キーがないときはボタンを出さない。
- VISION の年表は自分（self）の生年＋100年まで（生年がなければ20年）。buildLifeline の span に渡す。
- いつか・できた（v2.51）：VISION の年表（shown）は日付のある「まだ」だけ。日付のないやりたいこと（somedayList）とできたもの（doneList、doneDate の新しい順）は、次の節目の下の入口2行 → listOpen のシートで一覧。印で状態切り替え、名前で編集。
- できた日・年表に追加（v2.52）：FutureEditors の BucketEditor に doneDate 入力（status done のとき）と「年表に追加」（onAddToTimeline → addLifeLog、日付はできた日／まだなら今日、people はやりたいことの「誰と」）。重複の記録はしない（押した後そのシートでは押せない）。
- できたにするとき（v2.52）：印を押して「できた」になるときは donePrompt で日付を聞く（初期値今日）。できた一覧は PlanVsActual で「目標 → できた（○日早く/遅れ）」。

## 手紙をCOREへ・いつかに一本化・白い画面（v2.53）
- 手紙の一覧（LegacySection）は jibun のサブ画面（#/jibun/legacy、前の #/korekara/legacy も読み替え）。CORE の下に「未来への手紙」ボタン。VISION の下の「一覧でくわしく見る」は削除（やりたいこと一覧＝いつか）。BucketListSection は #/korekara/bucketList でまだ開ける。
- Google の取り直し（GIS の prompt none でも白いポップアップが一瞬開く）は、driveService.canRefreshNow（開いた・戻った15秒以内 or userAction の中）のときだけ。DriveAutoReconnect は開いた・戻った直後に、切れている／30分以内に切れるなら取り直す。使用中の5分前・触ったときの取り直しは REFRESH_WHILE_USING=false で止めた。手動バックアップ・復元は userAction で包む。
- 手紙（v2.54）：VISION の「＋未来への手紙」は外した。「何を残す？」の未来への手紙は CORE の手紙一覧（#/jibun/legacy）へ。LegacySection が intent "letter" を受け取って消す。VISION の年表には手紙を出さない（v2.56.1、forWho が bucket だけ）。節目の残りは今年中なら「あと○日」。
- 時間の線（v2.57）：`Lifeline.tsx`。左に線（今年に光る点）、年は1.6rem細字、年齢は年の下に小さく1行、節目はセージ色の薄いカード、やりたいことは薄いカード（やっているは枠つき）、残りは札（30日以内はACCENT塗り）。予定のない年の連続は「2033 – 2035」1行。参考：Timepage・Minimal Calendar・カウントダウン系アプリ。

## 入力ボタンの統一（v2.58）
- components/Fab.tsx（50px、ACCENT、SVGの＋）を全ページで使う：WriteButton（年表・CORE、選ぶシート）、HibiSection（日記の編集を開く）、KorekaraSection（やりたいことを足す）、TodoSection（上の入力欄を開く。composing のときだけ入力欄を出す、閉じる／戻るでしまう）。VISION の年ごとの＋は外した。
- v2.59：年表（KirokuSection）のカードを VISION と同じ見た目（枠なし・うすい面 rgba(236,230,218,0.04)・角丸14、名前は TEXT_SUB、印は札）に。縦幅（padding 6px）は前のまま。左の点は人の色のまま。VISION の年の横に控えめな＋（opacity 0.55、枠なし）を戻した。

## 毎朝4時のサーバーのバックアップ（v2.61、2026-12-23）
- functions/index.js（Cloud Functions v2、asia-northeast1、Node 22）。dailyBackup：毎日4:00 Asia/Tokyo。users/{持ち主} の下を全部（photoThumbs 以外）JSON にして「MYME 毎朝/MYME_毎朝バックアップ.json」を上書き、「MYME_ToDo.txt」に期限切れ・今日・7日以内・期限なしの重要を書く。serverBackupNow：設定の「今すぐ試す」（ID トークンで持ち主だけ）。結果は settings/serverBackupLast。
- サービスアカウントはドライブの容量を持てないので、ファイルは MYME（drive.file）が作り、Firebase の管理用サービスアカウント firebase-adminsdk-fbsvc@myme-c829c.iam.gserviceaccount.com（関数もこのアカウントで動く。setGlobalOptions の serviceAccount）に編集者で共有。前の宛先で共有済みなら設定のカードに「サーバーに共有し直す」（settings/serverBackup にファイルの id）。サーバーは中身の上書きだけ。前の日の分はドライブの版の履歴（30日ほど）。アプリの「戻す」はこのファイルを読まない（形が違う）。
- 公開は .github/workflows/functions.yml（今は手動 workflow_dispatch だけ）。要るもの：Firebase を Blaze に、CI のサービスアカウント（Secrets の FIREBASE_SERVICE_ACCOUNT ＝ firebase-adminsdk-fbsvc。github-action-… は無い）に 編集者・Cloud Functions 管理者・Cloud Run 管理者・サービス アカウント ユーザー。API の有効化は workflow が gcloud でする。
- ToDo の一番上の「もうすぐ来る日」（v2.66、`todo/SoonEvents.tsx`）：`upcomingEvents` で7日以内の家族の誕生日・毎年の日。ホームのToDoの欄には毎年の日だけ（誕生日は `BirthdayCard`）。ToDo には入れない（済みにしない）。自分の誕生日は出さない。
- 全部まとめて検索（v2.67）：探す計算は `src/domain/search.ts`（`buildDocs` が記録を「探せる1件」にそろえ、`findDocs` が絞る。日記本文だけは `searchDiary`＋タグ・人）。画面は `components/search/`（App の `SearchHost` がどのタブの上にも出す。開くのは `openSearch(種類)`、見出しの虫めがねは `SearchButton`）。選ぶと `setTarget` してその画面へ移り、画面側の `useTarget` が読み込み後に受け取って1件を開く。探せる記録の種類を足すときは `HitTarget`・`buildDocs`・`SearchHost` の `PLACE`・開く側の `useTarget` の4か所。年表の中だけの「探す」はこれに置き換えた
- 写真を大きく見る画面（v2.68）：指の動きは `hibi/usePhotoGestures.ts`（動かしている間は React を通さず transform を直接書く）、計算は `domain/photoZoom.ts`。ダブルタップ・2本指で拡大、拡大中はドラッグ（端まで来ても となりへは送らない。本人の指定、v2.68.1）、下に引くと閉じる、1回タップはボタンの出し入れ。左右の送りは1つの日記の中だけ（本人の指定）。矢印のボタンはマウスのときだけ
- **「資産」のタブの形**（v2.74、`#/money`。はじめの名前は「お金」。前は年表の右上の「家計」）：本人が3案から「残高が主役」を選んだ。最初の画面は `MoneyTop`（大きな残高と線＝`BalanceCurve`、下に入口4つ）、奥は `YearPage`（月を押しても画面は移らず中身が入れかわる）→ `ItemPage`、`BalancePage`（くわしく）、`FixedPage`、`EventPage`、`SummaryPage`。1年分の計算は `yearData.ts`。二重かもの知らせと家計簿の最初の年は「取り込む」の中
  - 線は始めの日・月の終わり・最後の日だけをつなぐ（`outline`。1日ごとだと給料日でギザギザ）。なぞっている間だけ1日ごとの線も出す
  - 色の役目：残高＝生成り、出費＝だいだい1色の濃さ3段、収入＝青緑だけ。ほかの色を足さない
- **家計の中身**（v2.70、2026-12-26）：本人が画面案から「1年を見返す」を選んだ（「今月あといくら」はマネフォのアプリの役目なので作らない）。画面は `components/money/`（`MoneyPage`・`MoneyImport`・`common`）、読み取りと集計は `domain/money.ts`、保存は `users/{uid}/moneyMonths/{YYYY-MM}` = `{ rows: MoneyRow[] }`（バックアップにも入る）
  - 元はマネーフォワード ME のアプリの「入出金データをダウンロード」の CSV（1年1ファイル、UTF-8 BOM つき）。drive.file のままなので、出し直すたびに Picker（`pickDriveCsv`、複数可）か端末のファイル選びで選んでもらう
  - 取り込み（`planImport` → `store.importMoney`）：年は中の日付で見て、その年を丸ごと入れかえる。45日以下の範囲しか無いファイル（Web 版の1か月分）はその範囲だけ。書く前に増えた・直った・消えたを見せる。MYME の中で明細は直さない
  - 合計は計算対象だけ（振替は元から計算対象外）。家計簿として見る最初の年（設定 `moneyStartYear`、初期 2025。つけ始めは2026年だが、2025年もカードと銀行が1年分つながっている）より前は、口座の一部しか無いので「口座の出入り」を口座ごとに出すだけ。足し合わせない・年どうしを比べない
  - 二重かも（`findDoubles`）：通販の履歴とほかの明細で同じ金額・7日以内。知らせるだけで消さない
  - 日記の「お金の記録　出費 ◯円　収入 ◯円」（`DayMoney`。カードは使った日とずれることがあるので参考の値。日にちを頼りにする機能は作らない）：その日の明細があるときだけ、この日の過去の上に出す。ふだんは金額だけの1行、押すと明細。別の日へ移ると閉じる
  - 家計は「AIに聞く」に渡している（2026-12-26 本人「明細も入れて」。上の「AIに聞く」）。検索・作戦会議・じぶんの下書きには渡していない
  - **見せ方6つ**（v2.71、本人「全部やってみて、要らないのは消す」）。計算は `domain/moneyInsight.ts`、画面は `components/money/` に1つずつ。消すときはその1つだけ外せる
    1. 分け方（決まって出る・ふだん・特別）：`partReader`、`PartBars`、`RowSheet`（明細を押すと直せる。設定 `moneyMarks`）。特別＝決まって出るもの以外で3万円以上かマネフォの「特別な支出」（引き出しは除く）
    2. 去年とくらべる：`compareItems`、`YearPage` の `Items`。年の途中は同じ月日まで。前の年が家計簿の年のときだけ
    3. 毎月決まって出るお金：`findFixed`・`findYearly`、`FixedPage`。名前から数字と空白を抜いて同じ相手とみなす
    4. 項目の中：`ItemPage`。 5. できごとの合計：`EventPage`（設定 `moneyEvents`。日にちはずれるので明細は本人が選ぶ）。 6. 1年のまとめ：`SummaryPage`、年表に出す年は設定 `moneyOnTimeline`（`YearMoney` を `KirokuSection` が年の見出しの下に出す。年表の記録にはしないので検索には渡らない）
  - **残高の推移**（v2.72、本人「残高推移が一番欲しい」）：`domain/moneyBalance.ts`、`BalancePage`。元はマネフォの Web 版「資産推移」の CSV（日付・合計・種類ごと。口座ごとは無い）。取り込みのシートは入出金の CSV と同じで、見出しを見て分ける（`isBalanceCsv`）。保存は設定 `moneyBalance` に年ごとの文字列でまとめる。つないだ口座だけで借りているお金は引かれていないので「財産」「資産」と呼ばない。全体の合計は入出金から逆算しない（株や投信の値動きが明細に無い）。本人は「やりたい時だけやる」→ 催促や「古い」の表示は出さない。出し口は `BalanceSource`（Android は intent で Chrome を名指し）
  - **銀行口座の残高**（v2.73、本人「株と投資信託除けば出来る？」）：`domain/moneyBank.ts`、`BalancePage` の「銀行口座」、入れる画面は `BankSheet`。本人が口座ごとに1回入れた残高（設定 `moneyBanks`）から、明細（計算対象外も含めてぜんぶ）で計算する。明細のある期間だけ、マイナスになる所から前は出さない。合計は口座がそろっている期間だけ。マネフォの「預金・現金」は証券口座の現金も入るので、くらべても合わない
  - 出費と収入は並べるだけで、足し引き（残り・差し引き）は出さない（本人の希望、2026-12-26）
  - 画面の重なりは `MoneyPage` の `views`（2つまで）。日記へ移るときは積んだ履歴を片付けてから（`toDiary`）。続きから開くのは日記から戻ったときと年表から来たときだけ（`takePlace`）
  - 戻し先：`keep/before-money-insight`（v2.70.6）、`keep/before-money`（v2.69）。本物の明細・金額・店名はコードにもテストにも書かない
