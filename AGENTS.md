# AGENTS.md — MYME を触る AI（Antigravity・Claude など）への作業ルール

このリポジトリは、持ち主がスマホで毎日使っている個人用アプリ **MYME**（https://myme-c829c.web.app）。
**main に push した瞬間に本番へ公開される**ので、下のルールを必ず守ること。設計の詳しい説明は `CLAUDE.md`、運用は `OPERATIONS.md`。

## いちばん大事なこと
1. **実データを壊さない。** 記録は Firestore（users/{uid}/…）とスマホの IndexedDB にある。保存の形（`src/domain/*.ts` の normalize〜、`LifeStore`）を変えるときは、古い形のデータも読めるようにする。データを消す・作り直す処理は入れない。
2. **このリポジトリは公開（public）。** 持ち主や家族の名前、住んでいる所、勤め先、契約しているサービス、API キー・パスワードは、コード・コメント・テスト・コミットメッセージに書かない（テストの名前は「花子」「太郎」などの仮の名前で）。Gemini の API キーは本人が MYME の設定に入れていて、Firestore の中にだけある。
3. **AI が2つ同時に触らない。** 作業を始める前に、持ち主が「今からこっちで作業する」と伝える約束。始める前に必ず `git pull origin main`。

## 直したら（push の前に毎回）
```
git pull origin main          # 最新にしてから
npm ci                        # 初回・package.json が変わったとき
npm run typecheck             # 型チェック（エラー0）
npm test                      # テスト（全部通る）
npm run build                 # ビルドが通る
```
- 変更ごとに `src/changelog.ts` の先頭に1つ足し、`package.json` の version を上げる（2.x の x を1つ。例 2.39.0 → 2.40.0）。設定 → 改訂履歴に出る。
- 大きな仕組みを足したら `CLAUDE.md` に数行で残す（次に触る AI が読む）。
- コミットメッセージは「v2.40: 何をしたか」の形で日本語。
- そのまま `git push origin main`。GitHub Actions（`.github/workflows/deploy.yml`）が テスト → ビルド → Firebase Hosting に公開する（2〜3分）。Actions が赤ければ公開されない。

## 押さえておくこと
- 画面の言葉・コメントはやさしい日本語。持ち主への返事も日本語。
- Firestore のルールは `firestore.rules` にあるが、Actions では反映されない（Firebase コンソールに本人が貼る）。変えたら本人に伝える。
- Google ドライブの権限は `drive.file` のまま広げない（ほかのファイルは Picker で本人が選んだものだけ）。
- Gemini（AI）の費用は本人のキー持ち。まとめて呼ぶ処理は、本人がボタンを押したときだけ・押す前に目安の円を出す。
- `android/` は別の中継アプリ（push で APK が作られる）。触らないなら関係ない。
- 戻すときのために `keep/…` のブランチが origin にある。消さない。
